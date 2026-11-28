// Escapes every regular-expression special character so user text is matched as plain text.
// Always use this before putting user input into a RegExp (search, assistant fallback).
function escapeRegex(value) {
  if (typeof value !== 'string') return '';
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = escapeRegex;
