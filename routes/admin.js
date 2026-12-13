const express = require('express');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Category = require('../models/Category');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const { getQueryString, isValidObjectId, parsePaging } = require('../utils/validators');
const { deleteImagesQuietly } = require('../utils/files');
const { getBlockedSellerIds } = require('../utils/blockedSellers');
const { runInTransaction } = require('../utils/transaction');
const auth = require('../middleware/auth');
const admin = require('../middleware/admin');
const router = express.Router();

// Every route in this file is for admins only (design 4.7, requirements 10.1). auth runs first (401 for a missing,
// invalid or expired token or a deleted user, 403 for a blocked account) and loads the CURRENT user from the database;
// admin then checks req.user.role (403 for anyone who is not an admin). Routes added to this router later are
// protected by the same line.
router.use(auth, admin);

const ORDER_STATUSES = ['Pending', 'Accepted', 'Rejected', 'Completed'];

// The user as the admin pages see it (design 4.7). Only these fields are ever sent: never the password or anything else.
const USER_FIELDS = 'name email phone department role isBlocked createdAt';
function toAdminUser(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    department: user.department,
    role: user.role,
    isBlocked: user.isBlocked === true,
    createdAt: user.createdAt,
  };
}

// ---- GET /api/admin/stats ----------------------------------------------------------------------
// design 4.7, requirements 10.2. Plain counts from the database:
//   { users, categories, products: { total, available, sold }, orders: { total, Pending, Accepted, Rejected, Completed } }
// `users` counts every account, admins included. Every order status is always present (0 when there is none).
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [users, categories, productGroups, orderGroups] = await Promise.all([
      User.countDocuments({}),
      Category.countDocuments({}),
      Product.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    ]);

    const products = { total: 0, available: 0, sold: 0 };
    for (const group of productGroups) {
      products.total += group.count;
      if (group._id === 'available') products.available = group.count;
      else if (group._id === 'sold') products.sold = group.count;
    }

    const orders = { total: 0, Pending: 0, Accepted: 0, Rejected: 0, Completed: 0 };
    for (const group of orderGroups) {
      orders.total += group.count;
      if (ORDER_STATUSES.includes(group._id)) orders[group._id] = group.count;
    }

    res.json({ users, categories, products, orders });
  })
);

// ---- GET /api/admin/users ----------------------------------------------------------------------
// design 4.7, requirements 11.1. Query: q (name or email), page, limit.
//   - q is read as plain text only (an array or an object such as q[$ne]=x is ignored), trimmed, escaped with
//     escapeRegex and matched case-insensitively, so "(" or ".*" are searched literally. An empty q is ignored.
//   - page / limit follow parsePaging (default 1 / 12, limit at most 50, anything invalid falls back to the default).
//   - Newest first, with _id as the tie-breaker, so pages never repeat or skip an account.
// Only the fields listed in the design are sent: never the password or anything else.
router.get(
  '/users',
  asyncHandler(async (req, res) => {
    const q = getQueryString(req.query.q);
    const { page, limit, skip } = parsePaging(req.query);

    const filter = {};
    if (q) {
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ name: pattern }, { email: pattern }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select(USER_FIELDS)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      User.countDocuments(filter),
    ]);

    const items = users.map(toAdminUser);

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// ---- PUT /api/admin/users/:id/block ------------------------------------------------------------
// design 4.7 and 5.12, requirements 11.2 and 11.4. Body { blocked: true | false }.
// Order of the checks: 404 (malformed or unknown id) -> 400 (the admin's own account) -> 403 (another admin)
// -> 400 (blocked is not a real boolean, with errors.blocked). Only `isBlocked` is written (plus the automatic
// updatedAt): no product and no order is touched. Repeating the current state is a normal success.
// Blocking takes effect at once: auth.js reads the user from the database on every request.
router.put(
  '/users/:id/block',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'User not found');
    const target = await User.findById(id).select('role').lean();
    if (!target) throw new HttpError(404, 'User not found');
    if (String(target._id) === String(req.user._id)) throw new HttpError(400, 'You cannot block or unblock your own account');
    if (target.role === 'admin') throw new HttpError(403, 'Admin accounts cannot be blocked or unblocked');

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    if (typeof body.blocked !== 'boolean') {
      throw new HttpError(400, 'Validation failed', undefined, { blocked: 'blocked must be true or false' });
    }

    // The filter repeats the "not an admin" rule, so the account cannot be changed if its role changed meanwhile.
    const updated = await User.findOneAndUpdate({ _id: id, role: { $ne: 'admin' } }, { $set: { isBlocked: body.blocked } }, { new: true })
      .select(USER_FIELDS)
      .lean();
    if (!updated) throw new HttpError(404, 'User not found');
    res.json({ user: toAdminUser(updated) });
  })
);

// ---- DELETE /api/admin/users/:id ---------------------------------------------------------------
// design 5.10, requirements 11.3, 11.4 and 11.6. Order of the checks: 404 (malformed or unknown id) -> 400 (the admin's
// own account) -> 403 (another admin) -> ONE transaction:
//   - any Accepted order with the user as buyer or seller -> 409 (nothing is changed);
//   - the image paths of the user's products are READ (the list is reset first: the callback can be retried);
//   - the user's products are deleted, every Pending order involving the user becomes Rejected, the user is deleted.
// Orders are NEVER deleted. The image files are removed only AFTER the commit, through deleteImagesQuietly, which
// accepts upload paths only: nothing is removed when the transaction fails, the 409 included.
router.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'User not found');
    const target = await User.findById(id).select('role').lean();
    if (!target) throw new HttpError(404, 'User not found');
    if (String(target._id) === String(req.user._id)) throw new HttpError(400, 'You cannot delete your own account');
    if (target.role === 'admin') throw new HttpError(403, 'Admin accounts cannot be deleted');

    let imagePaths = [];
    await runInTransaction(async (session) => {
      imagePaths = []; // reset: the callback can be retried
      const accepted = await Order.exists({ status: 'Accepted', $or: [{ buyer: id }, { seller: id }] }).session(session);
      if (accepted) throw new HttpError(409, 'User has an accepted order that is not completed');

      const products = await Product.find({ seller: id }).select('image').session(session).lean();
      await Product.deleteMany({ seller: id }, { session });
      await Order.updateMany({ $or: [{ buyer: id }, { seller: id }], status: 'Pending' }, { $set: { status: 'Rejected' } }, { session }); // orders are NEVER deleted
      const removed = await User.deleteOne({ _id: id, role: { $ne: 'admin' } }, { session });
      if (removed.deletedCount !== 1) throw new HttpError(404, 'User not found'); // gone (or no longer deletable) meanwhile: roll back
      imagePaths = products.map((product) => product.image); // only collect; no file work here
    });
    await deleteImagesQuietly(imagePaths); // runs only after a successful commit
    res.json({ message: 'User deleted' });
  })
);

// ---- GET /api/admin/products -------------------------------------------------------------------
// design 4.7 and 5.12, requirements 12.1. Query: status (available | sold), q, page, limit.
//   - ALL products are listed, the products of blocked sellers included: the public blocked-seller filter is NOT applied.
//   - status: any value that is not exactly "available" or "sold" (another word, an array, an object) is ignored.
//   - q: plain text only, trimmed, escaped with escapeRegex, matched case-insensitively in the title and the description.
//   - page / limit follow parsePaging. Newest first, with _id as the tie-breaker, so pages never repeat or skip a product.
// Each item is the ProductCard (no description) plus seller { _id, name, email, isBlocked }. The sellers of the page are
// read with ONE query; their phone and password are never selected.
const PRODUCT_STATUSES = ['available', 'sold'];

router.get(
  '/products',
  asyncHandler(async (req, res) => {
    const status = getQueryString(req.query.status);
    const q = getQueryString(req.query.q);
    const { page, limit, skip } = parsePaging(req.query);

    const filter = {};
    if (PRODUCT_STATUSES.includes(status)) filter.status = status;
    if (q) {
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: pattern }, { description: pattern }];
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select('title price image condition category status seller createdAt')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    const sellerIds = [...new Set(products.map((product) => String(product.seller)))];
    const sellers = sellerIds.length > 0 ? await User.find({ _id: { $in: sellerIds } }).select('name email isBlocked').lean() : [];
    const sellerById = new Map(sellers.map((seller) => [String(seller._id), seller]));

    const items = products.map((product) => {
      const seller = sellerById.get(String(product.seller));
      return {
        _id: product._id,
        title: product.title,
        price: product.price,
        image: product.image,
        condition: product.condition,
        category: product.category,
        status: product.status,
        createdAt: product.createdAt,
        seller: seller ? { _id: seller._id, name: seller.name, email: seller.email, isBlocked: seller.isBlocked === true } : null,
      };
    });

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// One order as the admin orders page sees it (design 4.7). Used by the list below and by the resolve route, so both
// send exactly the same shape. `buyer` and `seller` are the users read with { name, isBlocked } only (never a phone
// number, an e-mail or a password); a user that no longer exists is simply left out, and the snapshot names stay.
function toAdminOrder(order, buyer, seller) {
  const item = {
    _id: order._id,
    status: order.status,
    price: order.price,
    productTitle: order.productTitle,
    buyerName: order.buyerName,
    sellerName: order.sellerName,
    createdAt: order.createdAt,
    resolvedByAdmin: order.resolvedByAdmin === true,
    needsAction: order.status === 'Accepted' && !!seller && seller.isBlocked === true,
  };
  if (buyer) item.buyer = { _id: buyer._id, name: buyer.name, isBlocked: buyer.isBlocked === true };
  if (seller) item.seller = { _id: seller._id, name: seller.name, isBlocked: seller.isBlocked === true };
  return item;
}

// ---- GET /api/admin/orders ---------------------------------------------------------------------
// design 4.7, 5.11 and 5.13, requirements 12.3 and 12.7. Query: status, needsAction, page, limit.
//   - status: one of the four order statuses, anything else is ignored.
//   - needsAction: only the exact text "true" counts. A "stuck" order is an Accepted order whose seller is blocked.
//     With it, only stuck orders are listed. It is combined with status by AND (status=Pending with needsAction=true
//     lists nothing, because a stuck order is always Accepted).
//   - page / limit follow parsePaging. Newest first, with _id as the tie-breaker.
// Each item has exactly: _id, status, price, productTitle, buyerName, sellerName, createdAt, resolvedByAdmin (always a
// boolean), needsAction (computed for every row) and, only while the user still exists, buyer / seller { _id, name,
// isBlocked }. The snapshot names are always sent. The users of the page are read with ONE query, without their
// phone number: this list never contains a phone number, whatever the order status is (design 5.11).
router.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const status = getQueryString(req.query.status);
    const wantsStuck = getQueryString(req.query.needsAction) === 'true';
    const { page, limit, skip } = parsePaging(req.query);

    const filter = {};
    if (ORDER_STATUSES.includes(status)) filter.status = status;
    if (wantsStuck) {
      const blockedIds = await getBlockedSellerIds();
      filter.seller = { $in: blockedIds };
      if (filter.status === undefined || filter.status === 'Accepted') filter.status = 'Accepted';
      else filter.status = { $in: [] }; // a stuck order is always Accepted: any other status matches nothing
    }

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .select('status price productTitle buyerName sellerName createdAt resolvedByAdmin buyer seller')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Order.countDocuments(filter),
    ]);

    const userIds = [...new Set(orders.flatMap((order) => [String(order.buyer), String(order.seller)]))];
    const users = userIds.length > 0 ? await User.find({ _id: { $in: userIds } }).select('name isBlocked').lean() : [];
    const userById = new Map(users.map((user) => [String(user._id), user]));

    const items = orders.map((order) => toAdminOrder(order, userById.get(String(order.buyer)), userById.get(String(order.seller))));

    res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
  })
);

// ---- PUT /api/admin/orders/:id/resolve ---------------------------------------------------------
// design 5.13 and 4.7, requirements 12.7 and 11.6. Body { status: "Completed" | "Rejected" }.
// Resolves a STUCK order: an Accepted order whose seller is blocked (the seller cannot log in to finish it).
// Order of the checks: 404 (malformed or unknown id) -> 400 (status is not exactly "Completed" or "Rejected", with
// errors.status) -> 409 "Order is not a stuck order" (the order is not Accepted, or its seller is missing or not blocked).
// ONE transaction (the callback only does database work, so a retry is harmless):
//   - re-read the order and its seller and check they are still a stuck order;
//   - update the order with a CONDITIONAL update { _id, status: 'Accepted' } and require that exactly one order changed,
//     so two simultaneous resolves cannot both succeed: status = the chosen value, resolvedByAdmin = true;
//   - for "Rejected" only: a product that exists and is `sold` becomes `available` (nothing happens if it was deleted or
//     is already available). It stays hidden from the public while its seller is blocked (design 5.12).
// "Completed" leaves the product sold. Snapshots, buyer, seller, product and every other order are never touched, and the
// order is never deleted. The answer is read again after the commit: 200 { order } in the same shape as GET /admin/orders.
router.put(
  '/orders/:id/resolve',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'Order not found');
    const exists = await Order.exists({ _id: id });
    if (!exists) throw new HttpError(404, 'Order not found');

    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const status = body.status;
    if (status !== 'Completed' && status !== 'Rejected') {
      throw new HttpError(400, 'Invalid status', undefined, { status: 'Status must be Completed or Rejected' });
    }

    await runInTransaction(async (session) => {
      const order = await Order.findOne({ _id: id, status: 'Accepted' }).select('seller product').session(session).lean();
      const seller = order ? await User.findById(order.seller).select('isBlocked').session(session).lean() : null;
      if (!order || !seller || seller.isBlocked !== true) throw new HttpError(409, 'Order is not a stuck order');

      const changed = await Order.updateOne({ _id: id, status: 'Accepted' }, { $set: { status, resolvedByAdmin: true } }, { session });
      if (changed.modifiedCount !== 1) throw new HttpError(409, 'Order is not a stuck order');

      if (status === 'Rejected') {
        await Product.updateOne(
          { _id: order.product, status: 'sold' },
          { $set: { status: 'available' }, $inc: { listingRevision: 1 } },
          { session }
        );
      }
    });

    const resolved = await Order.findById(id).select('status price productTitle buyerName sellerName createdAt resolvedByAdmin buyer seller').lean();
    if (!resolved) throw new HttpError(404, 'Order not found');
    const users = await User.find({ _id: { $in: [resolved.buyer, resolved.seller] } }).select('name isBlocked').lean();
    const userById = new Map(users.map((user) => [String(user._id), user]));
    res.json({ order: toAdminOrder(resolved, userById.get(String(resolved.buyer)), userById.get(String(resolved.seller))) });
  })
);

// ---- admin categories: GET / POST / PUT / DELETE /api/admin/categories -------------------------
// design 4.3, requirements 12.4 to 12.6. A product stores its category as the NAME (text), so a category is "in use"
// while any product, of any status and any seller (a blocked seller included), has exactly that name. A category in
// use can be neither renamed nor deleted (409), so no product ever points at a name that no longer exists and no
// product document ever has to be updated. No transaction is used (design 4.3 asks for none). A product saved in the
// very instant after the in-use check is a documented residual race.
// Names are compared WITHOUT regard to letter case (the same collation as the public list); the unique index still
// stops an exact duplicate when two requests arrive together (error code 11000 -> 409).
const NAME_COLLATION = { locale: 'en', strength: 2 };
const CATEGORY_NAME_MAX = 40;

// Reads { name } from the body. Returns the trimmed name, or throws 400 { message, errors: { name } }.
function readCategoryName(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const fail = (message) => new HttpError(400, 'Validation failed', undefined, { name: message });
  const value = input.name;
  if (value === undefined || value === null) throw fail('Category name is required');
  if (typeof value !== 'string') throw fail('Category name must be text');
  const name = value.trim();
  if (name === '') throw fail('Category name is required');
  if (name.length > CATEGORY_NAME_MAX) throw fail(`Category name must be ${CATEGORY_NAME_MAX} characters or fewer`);
  return name;
}

const productsWord = (count) => `${count} ${count === 1 ? 'product' : 'products'}`;
const DUPLICATE_MESSAGE = 'A category with this name already exists';

// GET /api/admin/categories -> 200 { items: [{ _id, name, productCount }] }: all categories (no paging), sorted by name
// like the public list. The counts come from ONE aggregation over the products.
router.get(
  '/categories',
  asyncHandler(async (req, res) => {
    const [categories, counts] = await Promise.all([
      Category.find().select('name').sort({ name: 1 }).collation(NAME_COLLATION).lean(),
      Product.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
    ]);
    const countByName = new Map(counts.map((group) => [group._id, group.count]));
    res.json({ items: categories.map((category) => ({ _id: category._id, name: category.name, productCount: countByName.get(category.name) || 0 })) });
  })
);

// POST /api/admin/categories  { name } -> 201 { category: { _id, name, productCount: 0 } }
router.post(
  '/categories',
  asyncHandler(async (req, res) => {
    const name = readCategoryName(req.body);
    if (await Category.exists({ name }).collation(NAME_COLLATION)) throw new HttpError(409, DUPLICATE_MESSAGE);
    let category;
    try {
      category = await Category.create({ name });
    } catch (err) {
      if (err && err.code === 11000) throw new HttpError(409, DUPLICATE_MESSAGE); // created a moment ago by another request
      throw err;
    }
    res.status(201).json({ category: { _id: category._id, name: category.name, productCount: 0 } });
  })
);

// PUT /api/admin/categories/:id  { name } -> 200 { category }
// Order of the checks: 404 (malformed or unknown id) -> 400 (name) -> the same exact name is a 200 no-op -> 409 (the
// category is in use) -> 409 (another category already has that name, ignoring letter case). Products are never updated.
router.put(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'Category not found');
    const name = readCategoryName(req.body);
    let renamed;
    await runInTransaction(async (session) => {
      const category = await Category.findById(id).select('name').session(session).lean();
      if (!category) throw new HttpError(404, 'Category not found');
      const used = await Product.countDocuments({ category: category.name }).session(session);
      if (name === category.name) {
        renamed = { _id: category._id, name: category.name };
        return;
      }
      if (used > 0) throw new HttpError(409, `This category is used by ${productsWord(used)} and cannot be renamed`);
      if (await Category.exists({ name, _id: { $ne: id } }).collation(NAME_COLLATION).session(session)) throw new HttpError(409, DUPLICATE_MESSAGE);

      try {
        renamed = await Category.findOneAndUpdate(
          { _id: id },
          { $set: { name } },
          { new: true, runValidators: true, session }
        ).select('name').lean();
      } catch (err) {
        if (err && err.code === 11000) throw new HttpError(409, DUPLICATE_MESSAGE);
        throw err;
      }
      if (!renamed) throw new HttpError(404, 'Category not found');
    });
    const used = await Product.countDocuments({ category: renamed.name });
    res.json({ category: { _id: renamed._id, name: renamed.name, productCount: used } });
  })
);

// DELETE /api/admin/categories/:id -> 200 { message: "Category deleted" }; 404 for a malformed or unknown id; 409 while any
// product uses the name. No product or other record is touched.
router.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'Category not found');
    await runInTransaction(async (session) => {
      const category = await Category.findById(id).select('name').session(session).lean();
      if (!category) throw new HttpError(404, 'Category not found');
      const used = await Product.countDocuments({ category: category.name }).session(session);
      if (used > 0) throw new HttpError(409, `This category is used by ${productsWord(used)} and cannot be deleted`);
      const removed = await Category.deleteOne({ _id: id }, { session });
      if (removed.deletedCount !== 1) throw new HttpError(404, 'Category not found');
    });
    res.json({ message: 'Category deleted' });
  })
);

module.exports = router;
