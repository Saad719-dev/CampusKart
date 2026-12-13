const express = require('express');
const Category = require('../models/Category');
const Product = require('../models/Product');
const Order = require('../models/Order');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const { isString, hasMaxLength, isValidObjectId, getQueryString, parsePaging, parseFilterNumber } = require('../utils/validators');
const { getBlockedSellerIds } = require('../utils/blockedSellers');
const { deleteImagesQuietly } = require('../utils/files');
const { runInTransaction } = require('../utils/transaction');
const auth = require('../middleware/auth');
const uploadImage = require('../middleware/upload');

const router = express.Router();

// The allowed conditions are read from the model, so there is one list only (New, Like New, Used).
const CONDITIONS = Product.schema.path('condition').enumValues;

// ---- response shapes (design 4.1) ----------------------------------------------------------
// ProductCard: what a list shows. Never contains the seller's e-mail, phone or password.
function toProductCard(product) {
  return {
    _id: product._id,
    title: product.title,
    price: product.price,
    image: product.image,
    condition: product.condition,
    category: product.category,
    status: product.status,
    createdAt: product.createdAt,
  };
}

// Product: a ProductCard plus the description and the seller's id, name and department only.
function toProduct(product, seller) {
  return {
    ...toProductCard(product),
    description: product.description || '',
    seller: { _id: seller._id, name: seller.name, department: seller.department },
  };
}

// ---- create: validation ----------------------------------------------------------------------

// Reads one text field from the form. A missing or null value is "required"; any value that is not
// text (a number, an array from a repeated field, an object) is rejected, never converted.
function readText(input, field, label, errors) {
  const value = input[field];
  if (value === undefined || value === null) {
    errors[field] = `${label} is required`;
    return undefined;
  }
  if (!isString(value)) {
    errors[field] = `${label} must be text`;
    return undefined;
  }
  return value;
}

// The price arrives as text from the form (multipart): it is converted here to a real number, which
// must be finite and above 0. A real number (from a JSON request) is checked the same way.
function readPrice(input, errors) {
  const value = input.price;
  if (value === undefined || value === null) {
    errors.price = 'Price is required';
    return undefined;
  }
  let number;
  if (typeof value === 'number') {
    number = value;
  } else if (isString(value)) {
    const text = value.trim();
    if (text === '') {
      errors.price = 'Price is required';
      return undefined;
    }
    number = Number(text);
  } else {
    errors.price = 'Price must be a number greater than 0';
    return undefined;
  }
  if (!Number.isFinite(number) || number <= 0) {
    errors.price = 'Price must be a number greater than 0';
    return undefined;
  }
  return number;
}

// Checks the five fields the seller can send and collects ALL problems. Only these fields are ever
// read: a seller, status, image path, id, date or role in the form is ignored, because the server
// decides those. Returns the clean values, or throws 400 { message, errors }.
async function validateNewProduct(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const values = {};

  const title = readText(input, 'title', 'Title', errors);
  if (title !== undefined) {
    const trimmed = title.trim();
    if (trimmed === '') errors.title = 'Title is required';
    else if (!hasMaxLength(trimmed, 100)) errors.title = 'Title must be 100 characters or fewer';
    else values.title = trimmed;
  }

  // The description is optional: missing, null or blank means "none".
  if (input.description !== undefined && input.description !== null) {
    if (!isString(input.description)) {
      errors.description = 'Description must be text';
    } else {
      const trimmed = input.description.trim();
      if (!hasMaxLength(trimmed, 1000)) errors.description = 'Description must be 1000 characters or fewer';
      else if (trimmed !== '') values.description = trimmed;
    }
  }

  const price = readPrice(input, errors);
  if (price !== undefined) values.price = price;

  const category = readText(input, 'category', 'Category', errors);
  if (category !== undefined) {
    const trimmed = category.trim();
    if (trimmed === '') errors.category = 'Category is required';
    else values.category = trimmed;
  }

  const condition = readText(input, 'condition', 'Condition', errors);
  if (condition !== undefined) {
    const trimmed = condition.trim();
    if (trimmed === '') errors.condition = 'Condition is required';
    else if (!CONDITIONS.includes(trimmed)) errors.condition = `Condition must be ${CONDITIONS.slice(0, -1).join(', ')} or ${CONDITIONS[CONDITIONS.length - 1]}`;
    else values.condition = trimmed;
  }

  // The category must be the exact name of an existing category (checked in the database).
  if (values.category !== undefined && !(await Category.exists({ name: values.category }))) {
    errors.category = 'Category does not exist';
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return values;
}

// Admins manage the site but do not sell: refused before anything else happens, so no upload is read
// and no file is written (design 4.1).
function refuseAdmin(req, res, next) {
  if (req.user.role === 'admin') {
    return next(new HttpError(403, 'Admin accounts cannot create listings'));
  }
  next();
}

// POST /api/products  (any logged-in user except an admin)
// Order of work: log in check -> admin check -> read the upload -> validate -> save.
router.post(
  '/',
  auth,
  refuseAdmin,
  uploadImage,
  asyncHandler(async (req, res) => {
    // uploadImage has already stored the image (if one was sent), before the form was validated:
    // '/uploads/<name>' on the local disk.
    const newImagePath = req.file ? req.file.storedPath : null;
    let saved = false;
    try {
      const values = await validateNewProduct(req.body);
      let product;
      await runInTransaction(async (session) => {
        // Re-check category inside the same transaction used to create the product. Category delete/rename
        // transactions also touch Category and Product, so a concurrent category change is detected.
        const category = await Category.findOne({ name: values.category }).session(session).lean();
        if (!category) throw new HttpError(400, 'Validation failed', undefined, { category: 'Category does not exist' });
        await Category.updateOne({ _id: category._id }, { $inc: { revision: 1 } }, { session });
        const data = { ...values, seller: req.user._id };
        if (newImagePath) data.image = newImagePath;
        [product] = await Product.create([data], { session });
      });
      saved = true;
      res.status(201).json({ product: toProduct(product, req.user) });
    } catch (err) {
      // Nothing was saved, so no product refers to the new file: remove it (never any other file).
      if (!saved) await deleteImagesQuietly([newImagePath]);
      throw err;
    }
  })
);

// ---- list: GET /api/products ---------------------------------------------------------------

// Sorting uses this fixed list, never the text from the request. _id is the tie-breaker so pages
// never repeat or skip a product when several have the same date or price.
const SORTS = {
  latest: { createdAt: -1, _id: -1 },
  price_asc: { price: 1, _id: 1 },
  price_desc: { price: -1, _id: -1 },
};

// GET /api/products  (public) -> 200 { items, page, limit, total, totalPages }
// Only available products of sellers who are not blocked. Every query value must be text; anything
// else (a repeated parameter, q[$ne]=x, ...) is ignored as if it was not sent.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = getQueryString(req.query.q);
    const category = getQueryString(req.query.category);
    const condition = getQueryString(req.query.condition);
    const sortKey = getQueryString(req.query.sort);

    // Price filters: a number of 0 or more, else 400 with errors.<field>; min must not exceed max.
    const errors = {};
    const bounds = {};
    for (const field of ['minPrice', 'maxPrice']) {
      try {
        bounds[field] = parseFilterNumber(req.query[field], field);
      } catch (err) {
        if (!(err instanceof HttpError)) throw err;
        Object.assign(errors, err.errors);
      }
    }
    if (!errors.minPrice && !errors.maxPrice && bounds.minPrice !== undefined && bounds.maxPrice !== undefined && bounds.minPrice > bounds.maxPrice) {
      errors.maxPrice = 'maxPrice must not be less than minPrice';
    }
    if (Object.keys(errors).length > 0) {
      throw new HttpError(400, 'Invalid price filter', undefined, errors);
    }

    // The filter is built here, field by field, from values that are known to be text or numbers.
    const blockedIds = await getBlockedSellerIds();
    const filter = { status: 'available', seller: { $nin: blockedIds } };
    if (q) {
      // escapeRegex turns every special character into plain text, so "(" or ".*" are searched literally.
      const pattern = new RegExp(escapeRegex(q), 'i');
      filter.$or = [{ title: pattern }, { description: pattern }];
    }
    if (category) filter.category = category;
    if (condition) filter.condition = condition;
    if (bounds.minPrice !== undefined || bounds.maxPrice !== undefined) {
      filter.price = {};
      if (bounds.minPrice !== undefined) filter.price.$gte = bounds.minPrice;
      if (bounds.maxPrice !== undefined) filter.price.$lte = bounds.maxPrice;
    }

    const sort = SORTS[sortKey && Object.hasOwn(SORTS, sortKey) ? sortKey : 'latest'];
    const { page, limit, skip } = parsePaging(req.query);

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select('title price image condition category status createdAt seller')
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .populate({ path: 'seller', select: 'name' })
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({
      items: products.map((product) => ({ ...toProductCard(product), seller: { name: product.seller ? product.seller.name : null } })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

// ---- my products: GET /api/products/mine ---------------------------------------------------
// This route MUST stay registered above GET /:id below, otherwise "mine" would be read as a product id.

// GET /api/products/mine  (any logged-in user) -> 200 { items, page, limit, total, totalPages }
// The caller's own products, of ANY status, newest first (the My Listings page, requirements 2.5).
// Which products are shown is decided only by the token (req.user): nothing in the query string or
// body can select another user. An admin has no products of their own, so their list is simply empty.
// Query: status = "available" or "sold" shows only those; any other value (or a repeated or nested
// one) is ignored and every status is shown. page and limit work as everywhere (default 12, max 50).
router.get(
  '/mine',
  auth,
  asyncHandler(async (req, res) => {
    const filter = { seller: req.user._id };
    const status = getQueryString(req.query.status);
    if (status === 'available' || status === 'sold') filter.status = status;
    const { page, limit, skip } = parsePaging(req.query);

    const [products, total] = await Promise.all([
      Product.find(filter)
        .select('title description price image condition category status createdAt')
        .sort(SORTS.latest)
        .skip(skip)
        .limit(limit)
        .lean(),
      Product.countDocuments(filter),
    ]);

    res.json({
      items: products.map((product) => ({ ...toProductCard(product), description: product.description || '' })),
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  })
);

// ---- detail: GET /api/products/:id ---------------------------------------------------------

// GET /api/products/:id  (public) -> 200 { product }
// An available OR sold product (the page shows a "Sold" badge). 404 for an unknown or malformed id,
// and 404 when the seller is blocked, the same for every viewer.
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, 'Product not found');
    const product = await Product.findById(req.params.id).lean();
    if (!product) throw new HttpError(404, 'Product not found');

    const blockedIds = await getBlockedSellerIds();
    if (blockedIds.some((id) => String(id) === String(product.seller))) throw new HttpError(404, 'Product not found');

    // Only the seller's id, name and department are read: never the e-mail, phone or password.
    const seller = await User.findById(product.seller).select('name department').lean();
    if (!seller) throw new HttpError(404, 'Product not found');

    res.json({ product: toProduct(product, seller) });
  })
);

// ---- edit: PUT /api/products/:id -----------------------------------------------------------

// Runs BEFORE the upload is read, so a request that is not allowed never writes a file.
// Order of the checks: 404 (unknown or malformed id) -> 403 (not the owner) -> 409 (sold).
// Ownership is checked first, so someone else never learns whether a product is sold.
// Only the owner may edit (requirements 2.6). An admin is always refused (design 4.6, task 10.2), before the ownership
// check, so even an unusual record that makes an admin the owner cannot be edited by that admin (the same rule as
// mark-sold).
const checkCanEdit = asyncHandler(async (req, res, next) => {
  if (!isValidObjectId(req.params.id)) throw new HttpError(404, 'Product not found');
  const product = await Product.findById(req.params.id).select('seller status').lean();
  if (!product) throw new HttpError(404, 'Product not found');
  if (req.user.role === 'admin') throw new HttpError(403, 'Admin accounts cannot edit listings');
  if (String(product.seller) !== String(req.user._id)) throw new HttpError(403, 'Only the owner can edit this product');
  if (product.status !== 'available') throw new HttpError(409, 'A sold product cannot be edited');
  next();
});

// Checks the fields of an edit. Every field is OPTIONAL: a field that is left out stays as it is, and
// a field that is sent must pass the same rules as when the product is created (see validateNewProduct).
// The one difference is the description: a blank or null description REMOVES it. Only these five fields
// are ever read, so a seller, status, id, date or image text in the form is ignored.
// Returns { set, clearDescription } or throws 400 { message, errors }.
async function validateProductUpdate(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const set = {};
  let clearDescription = false;

  if (input.title !== undefined) {
    const title = readText(input, 'title', 'Title', errors);
    if (title !== undefined) {
      const trimmed = title.trim();
      if (trimmed === '') errors.title = 'Title is required';
      else if (!hasMaxLength(trimmed, 100)) errors.title = 'Title must be 100 characters or fewer';
      else set.title = trimmed;
    }
  }

  if (input.description !== undefined) {
    if (input.description === null) {
      clearDescription = true;
    } else if (!isString(input.description)) {
      errors.description = 'Description must be text';
    } else {
      const trimmed = input.description.trim();
      if (!hasMaxLength(trimmed, 1000)) errors.description = 'Description must be 1000 characters or fewer';
      else if (trimmed === '') clearDescription = true;
      else set.description = trimmed;
    }
  }

  if (input.price !== undefined) {
    const price = readPrice(input, errors);
    if (price !== undefined) set.price = price;
  }

  if (input.category !== undefined) {
    const category = readText(input, 'category', 'Category', errors);
    if (category !== undefined) {
      const trimmed = category.trim();
      if (trimmed === '') errors.category = 'Category is required';
      else if (!(await Category.exists({ name: trimmed }))) errors.category = 'Category does not exist';
      else set.category = trimmed;
    }
  }

  if (input.condition !== undefined) {
    const condition = readText(input, 'condition', 'Condition', errors);
    if (condition !== undefined) {
      const trimmed = condition.trim();
      if (trimmed === '') errors.condition = 'Condition is required';
      else if (!CONDITIONS.includes(trimmed)) errors.condition = `Condition must be ${CONDITIONS.slice(0, -1).join(', ')} or ${CONDITIONS[CONDITIONS.length - 1]}`;
      else set.condition = trimmed;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return { set, clearDescription };
}

// PUT /api/products/:id  (the owner only)  -> 200 { product }
// Form fields: any of title, description, price, category, condition, plus an optional file "image"
// that REPLACES the current image. The product is changed with ONE update; no transaction is needed.
// Files (design 5.5 / requirements 2.7): the database is saved first. Only after that succeeds is the
// OLD image deleted (and only when a new one was uploaded). If anything fails before the save, the NEW
// upload is deleted and the old image stays. uploadImage has already stored the new image on the local disk
// when this runs.
router.put(
  '/:id',
  auth,
  checkCanEdit,
  uploadImage,
  asyncHandler(async (req, res) => {
    const newImagePath = req.file ? req.file.storedPath : null;
    let saved = false;
    try {
      const { set, clearDescription } = await validateProductUpdate(req.body);
      if (newImagePath) set.image = newImagePath;

      // Nothing to change: answer with the product as it is, without writing anything.
      if (Object.keys(set).length === 0 && !clearDescription) {
        const current = await Product.findById(req.params.id).lean();
        if (!current) throw new HttpError(404, 'Product not found');
        return res.json({ product: toProduct(current, req.user) });
      }

      const update = {};
      if (Object.keys(set).length > 0) update.$set = set;
      if (clearDescription) update.$unset = { description: 1 };

      let before;
      await runInTransaction(async (session) => {
        if (set.category !== undefined) {
          const category = await Category.findOne({ name: set.category }).session(session).lean();
          if (!category) throw new HttpError(400, 'Validation failed', undefined, { category: 'Category does not exist' });
          await Category.updateOne({ _id: category._id }, { $inc: { revision: 1 } }, { session });
        }
        // The filter repeats the owner and "available" checks, so a product that was sold or deleted a
        // moment ago cannot be edited. Without { new: true } this returns the product as it was BEFORE
        // the edit, which is where the old image path comes from.
        before = await Product.findOneAndUpdate(
          { _id: req.params.id, seller: req.user._id, status: 'available' },
          update,
          { runValidators: true, session }
        ).lean();
      });
      if (!before) {
        const now = await Product.findById(req.params.id).select('seller status').lean();
        if (!now) throw new HttpError(404, 'Product not found');
        if (String(now.seller) !== String(req.user._id)) throw new HttpError(403, 'Only the owner can edit this product');
        if (now.status !== 'available') throw new HttpError(409, 'A sold product cannot be edited');
        throw new HttpError(409, 'The product could not be updated. Please try again.');
      }
      saved = true;

      // The edit is saved: the old image is no longer used. (The helper ignores the placeholder, the
      // sample images and anything that is not an upload path, and never throws.)
      if (newImagePath) await deleteImagesQuietly([before.image]);

      const after = { ...before, ...set };
      if (clearDescription) delete after.description;
      res.json({ product: toProduct(after, req.user) });
    } catch (err) {
      // Not saved: no product refers to the new file, so remove it. The old image is never touched here.
      if (!saved) await deleteImagesQuietly([newImagePath]);
      throw err;
    }
  })
);

// DELETE /api/products/:id  (the owner or an admin)  -> 200 { message }
// Order of the checks (design 5.5): 404 (malformed or unknown id) -> 403 (neither owner nor admin)
// -> 409 (the OWNER deletes a product that has an Accepted order; an admin may, for moderation).
// ONE transaction: re-check the Accepted order (owner only), reject the Pending orders, delete the
// product. Orders are never deleted. The image path is only COLLECTED inside the transaction (it may
// run more than once); the file is deleted after the commit, through the path-checking helper.
router.delete(
  '/:id',
  auth,
  asyncHandler(async (req, res) => {
    if (!isValidObjectId(req.params.id)) throw new HttpError(404, 'Product not found');
    const id = req.params.id;
    const product = await Product.findById(id).select('seller').lean();
    if (!product) throw new HttpError(404, 'Product not found');
    const isOwner = String(product.seller) === String(req.user._id);
    if (!isOwner && req.user.role !== 'admin') throw new HttpError(403, 'Only the owner or an admin can delete this product');

    let imagePaths = [];
    await runInTransaction(async (session) => {
      imagePaths = []; // reset: the callback can be retried
      // Read again inside the transaction: the product may have been deleted a moment ago.
      const current = await Product.findById(id).session(session).select('image').lean();
      if (!current) throw new HttpError(404, 'Product not found');
      if (isOwner) {
        const accepted = await Order.exists({ product: id, status: 'Accepted' }).session(session);
        if (accepted) throw new HttpError(409, 'This product has an accepted order and cannot be deleted');
      }
      await Order.updateMany({ product: id, status: 'Pending' }, { status: 'Rejected' }, { session });
      await Product.deleteOne({ _id: id }, { session }); // orders are NEVER deleted
      imagePaths = [current.image]; // only collect; no file work here
    });
    await deleteImagesQuietly(imagePaths); // runs only after a successful commit
    res.json({ message: 'Product deleted' });
  })
);

// ---- mark sold: PUT /api/products/:id/sold -------------------------------------------------
// design 5.5, requirements 2.6, 2.9, 2.10. The owner only (an admin is always refused, even when an unusual record
// makes the admin the owner). The request body is never read.
// Order of the checks, each with its own status: 404 (malformed or unknown id) -> 403 (admin, or not the owner)
// -> 409 (already sold) -> ONE transaction: claim the product (available -> sold), then reject its Pending orders.
// The callback only does database work, so a retry is harmless. Orders are never deleted and no file is touched.
router.put(
  '/:id/sold',
  auth,
  asyncHandler(async (req, res) => {
    const notOwner = () => new HttpError(403, 'Only the owner can mark this product as sold');
    const alreadySold = () => new HttpError(409, 'Product is already sold');

    if (!isValidObjectId(req.params.id)) throw new HttpError(404, 'Product not found');
    const id = req.params.id;
    const product = await Product.findById(id).select('seller status').lean();
    if (!product) throw new HttpError(404, 'Product not found');
    if (req.user.role === 'admin' || String(product.seller) !== String(req.user._id)) throw notOwner();
    if (product.status === 'sold') throw alreadySold();

    const sold = await runInTransaction(async (session) => {
      // The claim only matches while the product is still the caller's and still available.
      const claimed = await Product.findOneAndUpdate(
        { _id: id, seller: req.user._id, status: 'available' },
        { $set: { status: 'sold' }, $inc: { listingRevision: 1 } },
        { new: true, session }
      ).lean();
      if (!claimed) {
        // Changed after the checks above: find out why. Nothing has been written in this transaction.
        const now = await Product.findById(id).select('seller status').session(session).lean();
        if (!now) throw new HttpError(404, 'Product not found');
        if (String(now.seller) !== String(req.user._id)) throw notOwner();
        if (now.status === 'sold') throw alreadySold();
        throw new HttpError(409, 'The product could not be updated. Please try again.');
      }
      // Only after the product is claimed: its Pending orders (blocked buyers' included) become Rejected.
      await Order.updateMany({ product: id, status: 'Pending' }, { $set: { status: 'Rejected' } }, { session });
      return claimed;
    });
    res.json({ product: toProduct(sold, req.user) });
  })
);

module.exports = router;
