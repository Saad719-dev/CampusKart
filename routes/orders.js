const express = require('express');
const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const { isString, isValidObjectId, getQueryString, parsePaging } = require('../utils/validators');
const { runInTransaction } = require('../utils/transaction');
const auth = require('../middleware/auth');
const router = express.Router();

// The most products one request may order (requirements 6.2).
const MAX_ITEMS = 20;

// The reasons an item can be refused (design 5.3). They are shown to the buyer as they are.
const REASONS = {
  notFound: 'Product not found',
  sold: 'This product has already been sold',
  own: 'You cannot order your own product',
  sellerUnavailable: 'This seller is currently unavailable',
  alreadyPending: 'You already have a pending order for this item',
};

// Admins manage the marketplace but cannot buy (design 4.1). Runs before the body is even looked at.
function refuseAdmin(req, res, next) {
  if (req.user.role === 'admin') return next(new HttpError(403, 'Admin accounts cannot place orders'));
  next();
}

// ---- the request body -------------------------------------------------------------------------
// Only `productIds` is ever read. It must be a list of 1 to 20 text values with no repeats. A repeat is
// refused for the WHOLE request (nothing is processed): two valid ids that differ only in letter case are the
// same product; any other text is compared exactly as sent (it is never trimmed or changed).
// Returns the list, or throws 400 { message, errors: { productIds } }.
function readProductIds(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const ids = input.productIds;
  const fail = (message, detail) => new HttpError(400, message, undefined, { productIds: detail });
  if (!Array.isArray(ids)) throw fail('Validation failed', 'productIds must be a list of product ids');
  if (ids.length === 0 || ids.length > MAX_ITEMS) throw fail('Validation failed', `Send between 1 and ${MAX_ITEMS} product ids`);
  if (!ids.every(isString)) throw fail('Validation failed', 'Every product id must be text');
  const seen = new Set();
  for (const id of ids) {
    const key = isValidObjectId(id) ? id.toLowerCase() : id;
    if (seen.has(key)) throw fail('Duplicate product ids are not allowed', 'The same product id appears more than once');
    seen.add(key);
  }
  return ids;
}

// ---- one item ---------------------------------------------------------------------------------
// Returns { productId, ok: true, orderId } or { productId, ok: false, message }. Every value stored in the order
// comes from the database or from the logged-in user, never from the request.
async function orderOne(buyer, productId) {
  const refused = (message) => ({ productId, ok: false, message });
  if (!isValidObjectId(productId)) return refused(REASONS.notFound);

  try {
    return await runInTransaction(async (session) => {
      const product = await Product.findById(productId).select('title price seller status').session(session).lean();
      if (!product) return refused(REASONS.notFound);
      const seller = await User.findById(product.seller).select('name isBlocked').session(session).lean();
      if (!seller) return refused(REASONS.notFound);
      if (product.status !== 'available') return refused(REASONS.sold);
      if (String(product.seller) === String(buyer._id)) return refused(REASONS.own);
      if (seller.isBlocked) return refused(REASONS.sellerUnavailable);

      const claimed = await Product.findOneAndUpdate(
        { _id: product._id, status: 'available' },
        { $inc: { listingRevision: 1 } },
        { new: false, session }
      ).lean();
      if (!claimed) return refused(REASONS.sold);

      const orders = await Order.create([{
        buyer: buyer._id,
        seller: seller._id,
        product: product._id,
        productTitle: product.title,
        price: product.price,
        buyerName: buyer.name,
        sellerName: seller.name,
      }], { session });
      return { productId, ok: true, orderId: String(orders[0]._id) };
    });
  } catch (err) {
    // 11000 = the partial unique index {buyer, product} where status is Pending: this buyer already has one
    // (this also stops two simultaneous requests from creating two).
    if (err && err.code === 11000) return refused(REASONS.alreadyPending);
    // The data came from the database, so a validation failure here is a server problem, not the buyer's mistake.
    if (err instanceof mongoose.Error.ValidationError) throw new Error('An order could not be built from the stored data');
    throw err;
  }
}

// POST /api/orders  (a logged-in user who is not an admin)
//   body { productIds: [id, ...] }  -> 201 { created, results } when at least one order was created,
//                                      400 { message, created: 0, results } when none was.
// The items are processed one after another, in the order they were sent, and the results keep that order.
// One refused item never stops the rest. A database error is NOT turned into a refused item: it fails the request
// with the standard 500 (orders already created by earlier items in the same request stay).
router.post(
  '/',
  auth,
  refuseAdmin,
  asyncHandler(async (req, res) => {
    const productIds = readProductIds(req.body);
    const results = [];
    for (const productId of productIds) {
      results.push(await orderOne(req.user, productId));
    }
    const created = results.filter((result) => result.ok).length;
    if (created === 0) {
      return res.status(400).json({ message: 'No orders were created', created: 0, results });
    }
    res.status(201).json({ created, results });
  })
);

// ---- order lists: GET /api/orders/mine and GET /api/orders/incoming ------------------------------------------
// design 4.5 (shapes), 5.11 (phone privacy), 3 and 5.5 (snapshots); requirements 6.7, 6.8, 7.1, 7.6, 7.7, 12.7.
const STATUSES = ['Pending', 'Accepted', 'Rejected', 'Completed'];
// Only in these two states may the counterpart's phone number be shown (6.8, 7.6). Never for Pending or Rejected (7.7).
const PHONE_STATUSES = ['Accepted', 'Completed'];

// role 'buyer'  -> My Orders:       the caller's orders as the BUYER;  the counterpart is the seller.
// role 'seller' -> Incoming Orders: the caller's orders as the SELLER; the counterpart is the buyer.
// Which orders are listed is decided only by the logged-in user (req.user). Nothing in the query string or body can
// pick another user: the query is read as plain text, `status` is checked against a fixed list, and only
// page / limit / status are looked at.
async function listOrders(req, res, role) {
  const ownField = role === 'buyer' ? 'buyer' : 'seller';
  const otherField = role === 'buyer' ? 'seller' : 'buyer';
  const otherNameField = role === 'buyer' ? 'sellerName' : 'buyerName'; // the snapshot used when that user is gone

  const filter = { [ownField]: req.user._id };
  const status = getQueryString(req.query.status);
  if (STATUSES.includes(status)) filter.status = status; // anything else is ignored: the unfiltered list
  const { page, limit, skip } = parsePaging(req.query);

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .select(`status price productTitle createdAt resolvedByAdmin product ${otherField} ${otherNameField}`)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);

  // The products and the counterpart users of THIS page, in one query each (not one query per order).
  const unique = (values) => [...new Set(values.filter(Boolean).map(String))];
  const productIds = unique(orders.map((order) => order.product));
  const otherIds = unique(orders.map((order) => order[otherField]));
  const [products, others] = await Promise.all([
    productIds.length > 0 ? Product.find({ _id: { $in: productIds } }).select('image status').lean() : [],
    // Names and departments only. The phone, e-mail and password are not selected here.
    otherIds.length > 0 ? User.find({ _id: { $in: otherIds } }).select('name department').lean() : [],
  ]);
  const productById = new Map(products.map((product) => [String(product._id), product]));
  const otherById = new Map(others.map((user) => [String(user._id), user]));

  // Phones are fetched separately, only for counterparts that still exist AND belong to an Accepted or Completed
  // order on this page (design 5.11).
  const phoneOwnerIds = unique(
    orders.filter((order) => PHONE_STATUSES.includes(order.status) && otherById.has(String(order[otherField]))).map((order) => order[otherField])
  );
  const phones = phoneOwnerIds.length > 0 ? await User.find({ _id: { $in: phoneOwnerIds } }).select('phone').lean() : [];
  const phoneById = new Map(phones.map((user) => [String(user._id), user.phone]));

  const items = orders.map((order) => {
    const product = productById.get(String(order.product));
    const other = otherById.get(String(order[otherField]));
    // The live name and department while the user exists; otherwise only the name from the order snapshot.
    const counterpart = other ? { name: other.name, department: other.department } : { name: order[otherNameField] };
    if (other && PHONE_STATUSES.includes(order.status)) {
      const phone = phoneById.get(String(other._id));
      if (phone !== undefined) counterpart.phone = phone;
    }
    return {
      _id: order._id,
      status: order.status,
      price: order.price,
      productTitle: order.productTitle,
      createdAt: order.createdAt,
      resolvedByAdmin: order.resolvedByAdmin === true, // a missing or null value counts as false
      product: product ? { _id: product._id, image: product.image, status: product.status } : null, // null = deleted
      [otherField]: counterpart,
    };
  });

  res.json({ items, page, limit, total, totalPages: Math.ceil(total / limit) });
}

// GET /api/orders/mine  (any logged-in user; an admin has no orders, so the list is simply empty)
router.get(
  '/mine',
  auth,
  asyncHandler((req, res) => listOrders(req, res, 'buyer'))
);

// GET /api/orders/incoming  (any logged-in user; the orders for THEIR products)
router.get(
  '/incoming',
  auth,
  asyncHandler((req, res) => listOrders(req, res, 'seller'))
);

// ---- PUT /api/orders/:id/status -------------------------------------------------------------------------------
// design 5.4; requirements 7.2 to 7.5. Only the SELLER of the order may change its status.
const NEW_STATUSES = ['Accepted', 'Rejected', 'Completed'];

// Accept (Pending -> Accepted), one transaction: claim the order, claim the product, reject the other Pending orders.
// The callback can be retried, so it only does database work. Returns nothing; throws an HttpError on refusal.
async function acceptOrder(order) {
  await runInTransaction(async (session) => {
    // 0. The buyer must still exist and must not be blocked (a deleted buyer is treated the same way).
    const buyer = await User.findById(order.buyer).select('isBlocked').session(session).lean();
    if (!buyer || buyer.isBlocked) throw new HttpError(409, 'The buyer is blocked');

    // (a) claim the order. Only one of several simultaneous requests can match.
    const claimed = await Order.updateOne(
      { _id: order._id, seller: order.seller, status: 'Pending' },
      { $set: { status: 'Accepted' } },
      { session }
    );
    if (claimed.modifiedCount !== 1) throw new HttpError(400, 'Order is not pending');

    // (b) claim the product. A missing or already sold product does not match.
    const sold = await Product.updateOne(
      { _id: order.product, status: 'available' },
      { $set: { status: 'sold' }, $inc: { listingRevision: 1 } },
      { session }
    );
    if (sold.modifiedCount !== 1) throw new HttpError(409, 'This item has already been sold', 'ALREADY_SOLD');

    // (c) every other Pending order for the same product is rejected.
    await Order.updateMany(
      { product: order.product, status: 'Pending', _id: { $ne: order._id } },
      { $set: { status: 'Rejected' } },
      { session }
    );
  });
}

// The order as the seller sees it (same shape as GET /api/orders/incoming). Read again after the change.
async function sellerOrderView(orderId) {
  const order = await Order.findById(orderId)
    .select('status price productTitle createdAt resolvedByAdmin product buyer buyerName')
    .lean();
  if (!order) throw new HttpError(404, 'Order not found');
  const [product, buyer] = await Promise.all([
    Product.findById(order.product).select('image status').lean(),
    User.findById(order.buyer).select('name department').lean(),
  ]);
  const counterpart = buyer ? { name: buyer.name, department: buyer.department } : { name: order.buyerName };
  if (buyer && PHONE_STATUSES.includes(order.status)) {
    const withPhone = await User.findById(buyer._id).select('phone').lean();
    if (withPhone && withPhone.phone !== undefined) counterpart.phone = withPhone.phone;
  }
  return {
    _id: order._id,
    status: order.status,
    price: order.price,
    productTitle: order.productTitle,
    createdAt: order.createdAt,
    resolvedByAdmin: order.resolvedByAdmin === true,
    product: product ? { _id: product._id, image: product.image, status: product.status } : null,
    buyer: counterpart,
  };
}

// body { status: 'Accepted' | 'Rejected' | 'Completed' } -> 200 { order }
router.put(
  '/:id/status',
  auth,
  asyncHandler(async (req, res) => {
    // 1. Only the seller's own order is visible. Everyone else (buyer, other seller, admin) gets the same 404.
    const id = req.params.id;
    if (!isValidObjectId(id)) throw new HttpError(404, 'Order not found');
    const order = await Order.findOne({ _id: id, seller: req.user._id }).select('seller buyer product status').lean();
    if (!order) throw new HttpError(404, 'Order not found');

    // 2. The new status: plain text, exactly one of the three allowed values.
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
    const wanted = body.status;
    if (!isString(wanted) || !NEW_STATUSES.includes(wanted)) {
      throw new HttpError(400, 'Invalid status', undefined, { status: 'Invalid status' });
    }

    // 3. The allowed moves: Pending -> Accepted, Pending -> Rejected, Accepted -> Completed.
    if (wanted === 'Completed') {
      if (order.status !== 'Accepted') throw new HttpError(400, 'Order is not accepted');
      const done = await Order.updateOne({ _id: order._id, seller: order.seller, status: 'Accepted' }, { $set: { status: 'Completed' } });
      if (done.modifiedCount !== 1) throw new HttpError(400, 'Order is not accepted');
    } else {
      if (order.status !== 'Pending') throw new HttpError(400, 'Order is not pending');
      if (wanted === 'Rejected') {
        const done = await Order.updateOne({ _id: order._id, seller: order.seller, status: 'Pending' }, { $set: { status: 'Rejected' } });
        if (done.modifiedCount !== 1) throw new HttpError(400, 'Order is not pending');
      } else {
        try {
          await acceptOrder(order);
        } catch (err) {
          // The product could not be claimed, so this order can never be fulfilled: reject it (outside the rolled-back
          // transaction). Not done for "buyer is blocked": that order stays Pending.
          if (err instanceof HttpError && err.code === 'ALREADY_SOLD') {
            await Order.updateOne({ _id: order._id, status: 'Pending' }, { $set: { status: 'Rejected' } });
          }
          throw err;
        }
      }
    }
    res.json({ order: await sellerOrderView(order._id) });
  })
);

module.exports = router;
