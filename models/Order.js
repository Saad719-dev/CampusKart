const mongoose = require('mongoose');

const STATUSES = ['Pending', 'Accepted', 'Rejected', 'Completed'];

// A buyer's request to purchase ONE product (design 3). A cart with N items creates N orders.
//
// SNAPSHOTS: productTitle, price, buyerName and sellerName are copied from the database when the
// order is created, so the order history stays readable (and its price stays the same) even if the
// product is later edited or deleted, or a user is renamed or deleted. They are plain values stored
// in the order; nothing here depends on populating the Product or User documents. The order route
// (task 6.1) fills them in from the database, never from the request body (requirements 6.3).
// The name limits mirror the source fields (Product.title max 100, User.name max 60).
//
// What this model does NOT do (later routes do, tasks 6.1 to 6.3 and 7.4): check that the product is
// available or that the buyer is not the seller, or control which status changes are allowed.
//
// `cast: false` means a value of the wrong type (for example the text "100" as a price) is rejected
// instead of being quietly converted, the same rule as the User, Category and Product models.
const orderSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer is required'],
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller is required'],
    },

    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product is required'],
    },

    // ---- snapshots ----
    productTitle: {
      type: String,
      cast: false,
      required: [true, 'Product title is required'],
      trim: true,
      maxlength: [100, 'Product title must be 100 characters or fewer'],
    },

    // The product's price when the order was placed: a real number above 0.
    price: {
      type: Number,
      cast: false,
      required: [true, 'Price is required'],
      validate: {
        validator: (value) => Number.isFinite(value) && value > 0,
        message: 'Price must be a number greater than 0',
      },
    },

    buyerName: {
      type: String,
      cast: false,
      required: [true, 'Buyer name is required'],
      trim: true,
      maxlength: [60, 'Buyer name must be 60 characters or fewer'],
    },

    sellerName: {
      type: String,
      cast: false,
      required: [true, 'Seller name is required'],
      trim: true,
      maxlength: [60, 'Seller name must be 60 characters or fewer'],
    },

    status: {
      type: String,
      cast: false,
      enum: { values: STATUSES, message: 'Status must be Pending, Accepted, Rejected or Completed' },
      default: 'Pending',
    },

    // true when an admin resolved a stuck order (design 5.13); the pages then show "Resolved by admin".
    resolvedByAdmin: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true } // createdAt, updatedAt
);

// Indexes (design 3).
orderSchema.index({ buyer: 1 }); // a buyer's own orders
orderSchema.index({ seller: 1 }); // a seller's incoming orders
orderSchema.index({ product: 1, status: 1 }); // the orders of one product, by status

// A buyer can have only ONE Pending order for a product, even when two requests arrive at the same
// moment (requirements 6.5). It is a PARTIAL unique index: it applies only to documents whose status
// is 'Pending', so
//   - different buyers can all have a Pending order for the same product,
//   - the same buyer can have any number of Accepted / Rejected / Completed orders for it (history),
//   - and when an order stops being Pending, the buyer may place a new Pending one.
orderSchema.index(
  { buyer: 1, product: 1 },
  { unique: true, partialFilterExpression: { status: 'Pending' } }
);

module.exports = mongoose.model('Order', orderSchema);
