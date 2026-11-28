const express = require('express');
const Category = require('../models/Category');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

// GET /api/categories  (public) -> 200 { items: [{ _id, name }] }, sorted by name.
// Every page that needs the category list (home, filters, add-product form) loads it from here, so
// the names are never written in the frontend (design 3). The collation makes the sort ignore
// capital letters, so a category an admin adds as "gadgets" is listed between "Electronics" and
// "Other", not after every capitalised name.
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const categories = await Category.find()
      .select('name')
      .sort({ name: 1 })
      .collation({ locale: 'en', strength: 2 })
      .lean();
    res.json({ items: categories.map((category) => ({ _id: category._id, name: category.name })) });
  })
);

module.exports = router;
