const express = require('express');
const Product = require('../models/Product');
const Category = require('../models/Category');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const { isString, hasMaxLength } = require('../utils/validators');
const { getBlockedSellerIds } = require('../utils/blockedSellers');
const { generateDescription, extractSearchFilters } = require('../utils/gemini');
const { descriptionLimiter, assistantLimiter } = require('../middleware/rateLimit');
const auth = require('../middleware/auth');

const router = express.Router();

// The allowed conditions are read from the model, so there is one list only (New, Like New, Used).
const CONDITIONS = Product.schema.path('condition').enumValues;

// A missing, null or empty (whitespace-only) optional value counts as absent.
function isAbsent(value) {
  return value === undefined || value === null || (isString(value) && value.trim() === '');
}

// Validates the body of POST /api/ai/description (design 4.6, requirements 8.3). Every problem is
// collected into one `errors` map. Only the four known fields are read; anything else is ignored.
// Returns { title, category?, condition?, price? } ready for generateDescription().
function validateDescriptionInput(body) {
  const input = body && typeof body === 'object' ? body : {};
  const errors = {};
  const values = {};

  // title: required string, at most 100 characters after trimming.
  if (isAbsent(input.title)) {
    errors.title = 'Title is required';
  } else if (!isString(input.title)) {
    errors.title = 'Title must be text';
  } else if (!hasMaxLength(input.title, 100)) {
    errors.title = 'Title must be 100 characters or fewer';
  } else {
    values.title = input.title.trim();
  }

  // category: optional string, at most 40 characters (the Category name limit). It is only
  // prompt data, so it is not looked up in the database.
  if (!isAbsent(input.category)) {
    if (!isString(input.category)) errors.category = 'Category must be text';
    else if (!hasMaxLength(input.category, 40)) errors.category = 'Category must be 40 characters or fewer';
    else values.category = input.category.trim();
  }

  // condition: optional, exactly one of the allowed values.
  if (!isAbsent(input.condition)) {
    const condition = isString(input.condition) ? input.condition.trim() : undefined;
    if (!CONDITIONS.includes(condition)) {
      errors.condition = `Condition must be ${CONDITIONS.slice(0, -1).join(', ')} or ${CONDITIONS[CONDITIONS.length - 1]}`;
    } else {
      values.condition = condition;
    }
  }

  // price: optional, a number or numeric text (at most 20 characters), finite and greater than 0.
  if (!isAbsent(input.price)) {
    let price;
    if (typeof input.price === 'number') {
      price = input.price;
    } else if (isString(input.price) && hasMaxLength(input.price, 20)) {
      price = Number(input.price.trim());
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      errors.price = 'Price must be a number greater than 0';
    } else {
      values.price = price;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return values;
}

// POST /api/ai/description  (any logged-in user, admins included; design 4.1 and 4.6)
// Order: log in check -> description limiter (10 requests / 10 min per IP) -> validate -> Gemini.
// Gemini failures arrive as HttpError 502 "AI is unavailable, please write it yourself" from
// utils/gemini.js and go to the error handler unchanged.
router.post(
  '/description',
  auth,
  descriptionLimiter,
  asyncHandler(async (req, res) => {
    const { title, category, condition, price } = validateDescriptionInput(req.body);
    const description = await generateDescription({ title, category, condition, price });
    res.json({ description });
  })
);

// ---- AI shopping assistant: POST /api/ai/assistant (task 9.1, design 4.6, 5.7, 5.12) -------
const ASSISTANT_LIMIT = 8;
const MESSAGE_MAX = 300;
const KEYWORD_MAX = 50;
const FALLBACK_MAX_WORDS = 8;
const NEWEST_FIRST = { createdAt: -1, _id: -1 };
const CARD_FIELDS = 'title price image condition category status createdAt';

// Common English and Roman Urdu words that say nothing about the item. They are left out of the
// fallback search so that, for example, "for" or "chahiye" does not match unrelated listings.
const FILLER_WORDS = new Set([
  // English
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'are', 'any', 'some', 'want', 'need', 'needs', 'looking',
  'find', 'show', 'get', 'buy', 'please', 'can', 'you', 'have', 'has', 'under', 'below', 'less', 'than', 'over',
  'above', 'upto', 'max', 'maximum', 'cheap', 'cheaper', 'cheapest', 'price', 'budget', 'item', 'items', 'thing',
  'things', 'stuff', 'good', 'best', 'nice', 'rupees', 'rupee', 'pkr',
  // Roman Urdu
  'mujhe', 'mujhay', 'mujhy', 'muje', 'chahiye', 'chahiyay', 'chahye', 'chaiye', 'chahie', 'tak', 'hai', 'hain',
  'aur', 'mein', 'main', 'wala', 'wali', 'wale', 'kya', 'koi', 'kuch', 'sasta', 'sasti', 'saste', 'liye', 'lye',
  'andar', 'say', 'bhi', 'nahi', 'dena', 'chahta', 'chahti', 'hoon', 'hun', 'rupay', 'rupaye',
]);

// ProductCard (design 4.1). Never contains seller details.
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

// message: required text, trimmed, 1-300 characters. Anything else is a 400 with errors.message.
function validateAssistantMessage(body) {
  const input = body && typeof body === 'object' ? body : {};
  const value = input.message;
  let error;
  if (value === undefined || value === null) error = 'Message is required';
  else if (!isString(value)) error = 'Message must be text';
  else if (value.trim() === '') error = 'Message is required';
  else if (!hasMaxLength(value, MESSAGE_MAX)) error = `Message must be ${MESSAGE_MAX} characters or fewer`;
  if (error) throw new HttpError(400, 'Validation failed', undefined, { message: error });
  return value.trim();
}

// Checks Gemini's three values (requirements 9.3). Invalid values become null; nothing Gemini sent
// is ever used as a query object. Returns null when Gemini gave nothing usable at all.
function validateFilters(raw, categoryNames) {
  if (!raw || typeof raw !== 'object') return null;

  let category = null;
  if (isString(raw.category) && raw.category.trim() !== '') {
    const wanted = raw.category.trim().toLowerCase();
    const match = categoryNames.find((name) => name.toLowerCase() === wanted);
    if (match) category = match; // the exact name stored in the database
  }

  let keyword = null;
  if (isString(raw.keyword)) {
    const text = raw.keyword.trim();
    if (text.length >= 1 && text.length <= KEYWORD_MAX) keyword = text;
  }

  let maxPrice = null;
  if (typeof raw.maxPrice === 'number' && Number.isFinite(raw.maxPrice) && raw.maxPrice > 0) maxPrice = raw.maxPrice;

  return { category, keyword, maxPrice };
}

// Meaningful words of the original message for the fallback search: letters/digits only, at least
// 3 characters, no pure numbers, no filler words, no repeats, at most 8.
function fallbackWords(message) {
  const words = [];
  for (const word of message.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 3 || /^\p{N}+$/u.test(word) || FILLER_WORDS.has(word) || words.includes(word)) continue;
    words.push(word);
    if (words.length === FALLBACK_MAX_WORDS) break;
  }
  return words;
}

async function findCards(filter) {
  const products = await Product.find(filter).select(CARD_FIELDS).sort(NEWEST_FIRST).limit(ASSISTANT_LIMIT).lean();
  return products.map(toProductCard);
}

// POST /api/ai/assistant  (public; 20 requests / 10 min per IP)
// -> 200 { reply, interpreted: { category, keyword, maxPrice } | null, products: ProductCard[] (max 8), usedFallback }
// Never answers 502: when Gemini fails, the fallback search runs (design 4.6, 5.7).
router.post(
  '/assistant',
  assistantLimiter,
  asyncHandler(async (req, res) => {
    const message = validateAssistantMessage(req.body);

    const categoryNames = (await Category.find().select('name').lean()).map((category) => category.name);

    let raw = null;
    try {
      raw = await extractSearchFilters(message, categoryNames);
    } catch (err) {
      raw = null; // the helper never throws; this is only a safety net
    }
    const interpreted = validateFilters(raw, categoryNames);
    const usable = interpreted && (interpreted.category || interpreted.keyword || interpreted.maxPrice);

    // Both queries are built here, field by field, and both hide blocked sellers (design 5.12).
    const blockedIds = await getBlockedSellerIds();

    let products = [];
    if (usable) {
      const filter = { status: 'available', seller: { $nin: blockedIds } };
      if (interpreted.category) filter.category = interpreted.category;
      if (interpreted.maxPrice) filter.price = { $lte: interpreted.maxPrice };
      if (interpreted.keyword) {
        const pattern = new RegExp(escapeRegex(interpreted.keyword), 'i');
        filter.$or = [{ title: pattern }, { description: pattern }];
      }
      products = await findCards(filter);

      // Retry once without the keyword when it was combined with a category or price limit and nothing
      // matched (for example keyword "sports items" with category Sports: no listing text says "sports
      // items"). The copy keeps every other filter of the main query: status, blocked sellers, category, price.
      if (products.length === 0 && interpreted.keyword && (interpreted.category || interpreted.maxPrice)) {
        const withoutKeyword = { ...filter };
        delete withoutKeyword.$or;
        products = await findCards(withoutKeyword);
      }
    }

    if (products.length > 0) {
      const count = products.length;
      return res.json({
        reply: `I found ${count} matching item${count === 1 ? '' : 's'} for you.`,
        interpreted,
        products,
        usedFallback: false,
      });
    }

    // Fallback: a plain keyword search on the original words, without category or price filters.
    const words = fallbackWords(message);
    if (words.length > 0) {
      const patterns = words.map((word) => new RegExp(escapeRegex(word), 'i'));
      const filter = {
        status: 'available',
        seller: { $nin: blockedIds },
        $or: patterns.flatMap((pattern) => [{ title: pattern }, { description: pattern }]),
      };
      products = await findCards(filter);
    }

    const count = products.length;
    res.json({
      reply:
        count > 0
          ? `I could not find an exact match, but here ${count === 1 ? 'is 1 item' : `are ${count} items`} related to your message.`
          : 'Sorry, I could not find anything matching that. Try different words, or browse the categories on the products page.',
      interpreted,
      products,
      usedFallback: true,
    });
  })
);

module.exports = router;
