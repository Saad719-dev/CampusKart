const HttpError = require('./HttpError');

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

// --- Strings -----------------------------------------------------------------

// True only for real strings (not arrays, objects, numbers, null, undefined).
function isString(value) {
  return typeof value === 'string';
}

// Query-string rule (design 4.1): a non-string value (array, object such as q[$ne]=x)
// is ignored as if absent, and so is an empty or whitespace-only string.
// Returns the trimmed string, or undefined.
function getQueryString(value) {
  if (!isString(value)) return undefined;
  const text = value.trim();
  return text === '' ? undefined : text;
}

// Length helpers. They work on strings only (anything else is false) and measure the
// text after trimming, so padding with spaces cannot beat a limit.
function hasMaxLength(value, max) {
  return isString(value) && value.trim().length <= max;
}

function hasLengthBetween(value, min, max) {
  if (!isString(value)) return false;
  const length = value.trim().length;
  return length >= min && length <= max;
}

// --- Ids ---------------------------------------------------------------------

// A MongoDB ObjectId as text: exactly 24 hex characters. Anything else (including
// objects like { "$gt": "" }) is not a valid id. Routes answer 404 for an invalid id.
function isValidObjectId(value) {
  return isString(value) && /^[a-f0-9]{24}$/i.test(value);
}

// --- Numbers -----------------------------------------------------------------

// Whole number >= 1 written as digits, otherwise the fallback.
function toPositiveInt(value, fallback) {
  if (!isString(value)) return fallback;
  const text = value.trim();
  if (!/^\d+$/.test(text)) return fallback;
  const number = Number(text);
  return Number.isSafeInteger(number) && number >= 1 ? number : fallback;
}

// Paging rule (design 4.1): page and limit are never errors. A value that is not a whole
// number of at least 1 is replaced by its default (page 1, limit 12); a limit above 50
// becomes 50. Returns { page, limit, skip }.
function parsePaging(query) {
  const source = query || {};
  const page = toPositiveInt(source.page, DEFAULT_PAGE);
  const limit = Math.min(toPositiveInt(source.limit, DEFAULT_LIMIT), MAX_LIMIT);
  return { page, limit, skip: (page - 1) * limit };
}

// Filter-number rule (design 4.1) for minPrice / maxPrice. A missing, non-string or empty
// value is ignored (returns undefined). Otherwise the text must be a finite number of 0 or
// more, as JavaScript reads it (for example "0", "1500", "12.5", "1e3"); anything else
// ("abc", "-5", "Infinity", "1e999") throws HttpError 400 with errors: { <field>: "..." }.
// Checking minPrice > maxPrice is the caller's job, because it needs both values.
function parseFilterNumber(value, field) {
  const text = getQueryString(value);
  if (text === undefined) return undefined;
  const number = Number(text);
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpError(400, `Invalid ${field}`, undefined, {
      [field]: `${field} must be a number of 0 or more`,
    });
  }
  return number + 0; // turns -0 into 0
}

module.exports = {
  DEFAULT_PAGE,
  DEFAULT_LIMIT,
  MAX_LIMIT,
  isString,
  getQueryString,
  hasMaxLength,
  hasLengthBetween,
  isValidObjectId,
  parsePaging,
  parseFilterNumber,
};
