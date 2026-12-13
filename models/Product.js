const mongoose = require('mongoose');

const CONDITIONS = ['New', 'Like New', 'Used'];
const STATUSES = ['available', 'sold'];
const DEFAULT_IMAGE = '/img/placeholder.png';

// One item for sale (design 3). There is no quantity: each product is a single item.
//
// What this model does NOT check (the routes do, in tasks 3.5 and 3.7):
//   - that `category` is the name of an existing Category (it is plain text here, not a reference);
//   - that `seller` is an existing, unblocked user (it only has to be a valid user id);
//   - converting the price from the text sent by a form into a number.
//
// `cast: false` means a value of the wrong type (for example the text "100" or `true` as a price,
// or a number as a title) is rejected instead of being quietly converted, the same rule as the
// User and Category models.
const productSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      cast: false,
      required: [true, 'Title is required'],
      trim: true,
      maxlength: [100, 'Title must be 100 characters or fewer'],
    },

    description: {
      type: String,
      cast: false,
      trim: true,
      maxlength: [1000, 'Description must be 1000 characters or fewer'],
    },

    // A real number above 0. (Mongoose's own `min` allows 0, so a custom check is used. It also
    // refuses NaN and Infinity, which a Number field would otherwise accept.)
    price: {
      type: Number,
      cast: false,
      required: [true, 'Price is required'],
      validate: {
        validator: (value) => Number.isFinite(value) && value > 0,
        message: 'Price must be a number greater than 0',
      },
    },

    // The NAME of a category, for example "Electronics" (see the note above).
    category: {
      type: String,
      cast: false,
      required: [true, 'Category is required'],
      trim: true,
    },

    condition: {
      type: String,
      cast: false,
      required: [true, 'Condition is required'],
      enum: { values: CONDITIONS, message: 'Condition must be New, Like New or Used' },
    },

    // Path of the image, for example /uploads/<random-name>.jpg. Products without an upload show
    // the placeholder.
    image: {
      type: String,
      cast: false,
      default: DEFAULT_IMAGE,
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller is required'],
    },

    status: {
      type: String,
      cast: false,
      enum: { values: STATUSES, message: 'Status must be available or sold' },
      default: 'available',
    },

    // Internal transaction-revision counter. Listing and order transactions increment this field
    // so concurrent changes to availability serialize on the Product document.
    listingRevision: {
      type: Number,
      select: false,
      default: 0,
    },
  },
  { timestamps: true } // createdAt, updatedAt
);

// Indexes (design 3).
productSchema.index({ title: 'text', description: 'text' }); // text search (kept for future use, design 5.8)
productSchema.index({ status: 1, category: 1, price: 1 }); // the public list: available, by category, by price
productSchema.index({ seller: 1 }); // a seller's own products

module.exports = mongoose.model('Product', productSchema);
