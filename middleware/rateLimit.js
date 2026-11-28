const rateLimit = require('express-rate-limit');
const HttpError = require('../utils/HttpError');

// Rate limits from design 4.1 (per IP address). They are fixed: never lowered, raised, made
// configurable or switched off for testing. express-rate-limit keeps its counters in the memory
// of the running Node process (separate counters for each limiter), so restarting the server
// clears them.
const MINUTE = 60 * 1000;

function createLimiter({ windowMs, limit, message }) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: true, // RateLimit-* headers, plus Retry-After when blocked
    legacyHeaders: false,
    // Go through the central error handler so a 429 has the same JSON format as every
    // other error: { "message": "..." }
    handler: (req, res, next) => next(new HttpError(429, message)),
  });
}

// Whole API: 300 requests / 15 min. Applied in server.js to everything under /api.
const apiLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 300,
  message: 'Too many requests. Please try again later.',
});

// Signup and login: 10 requests / 15 min. Apply the same limiter to both routes (task 2.2, 2.3).
const authLimiter = createLimiter({
  windowMs: 15 * MINUTE,
  limit: 10,
  message: 'Too many login or signup attempts. Please try again in a few minutes.',
});

// POST /api/ai/assistant: 20 requests / 10 min (task 9.1).
const assistantLimiter = createLimiter({
  windowMs: 10 * MINUTE,
  limit: 20,
  message: 'Too many assistant requests. Please wait a few minutes and try again.',
});

// POST /api/ai/description: 10 requests / 10 min (task 8.2).
const descriptionLimiter = createLimiter({
  windowMs: 10 * MINUTE,
  limit: 10,
  message: 'Too many description requests. Please wait a few minutes and try again.',
});

module.exports = { apiLimiter, authLimiter, assistantLimiter, descriptionLimiter };
