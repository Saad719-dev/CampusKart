const mongoose = require('mongoose');

// A product category. The 6 default categories are created by scripts/seed.js (task 3.1); the admin
// adds, renames and deletes categories later (task 7.5). A product stores the category NAME as text,
// and the route checks that the name exists here (design 3).
//
// `cast: false` means a name that is not a string (a number, a boolean, an array, an object) is
// rejected instead of being quietly turned into text, the same rule as the User model.
// The unique index stops two categories with the same name (an exact match, after trimming); a
// duplicate is reported by MongoDB as error code 11000 when the category is saved.
const categorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      cast: false,
      required: [true, 'Category name is required'],
      unique: true,
      trim: true,
      maxlength: [40, 'Category name must be 40 characters or fewer'],
    },
    // Internal transaction-revision counter used to serialize category changes against product writes.
    revision: {
      type: Number,
      select: false,
      default: 0,
    },
  },
  { timestamps: true } // createdAt, updatedAt
);

module.exports = mongoose.model('Category', categorySchema);
