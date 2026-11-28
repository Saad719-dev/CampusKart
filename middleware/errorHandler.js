const mongoose = require('mongoose');
const HttpError = require('../utils/HttpError');

// Mounted after all /api routes: any /api request that matched nothing gets a JSON 404.
function notFoundHandler(req, res, next) {
  next(new HttpError(404, 'Route not found'));
}

// The one place where errors become responses. Body format (requirements 13.6):
//   { "message": "...", "errors": { field: "..." } }   (`errors` only for validation)
// Stack traces and internal details are never sent to the client.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // If the response has already started, Express must close the connection itself.
  if (res.headersSent) return next(err);

  let status = 500;
  let message = 'Something went wrong. Please try again later.';
  let errors;
  let unexpected = false;

  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
    errors = err.errors;
  } else if (err && err.name === 'MulterError') {
    // Upload problems (file too large, unexpected field, ...) are the client's mistake.
    status = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'Image is too large. The maximum size is 2 MB.'
        : err.message;
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400;
    message = 'Validation failed';
    errors = {};
    for (const field of Object.keys(err.errors)) {
      errors[field] = err.errors[field].message;
    }
  } else if (err instanceof mongoose.Error.CastError) {
    if (err.path === '_id' || err.kind === 'ObjectId') {
      // Malformed id: 404, the same as an id that does not exist (design 4.1).
      status = 404;
      message = 'Not found';
    } else {
      status = 400;
      message = 'Invalid value';
      errors = { [err.path]: 'Invalid value' };
    }
  } else if (err && err.type === 'entity.parse.failed') {
    // express.json(): malformed JSON. The parser's own message can quote the body, so it is not used.
    status = 400;
    message = 'Invalid JSON in request body';
  } else if (err && err.type === 'entity.too.large') {
    // express.json(): body above the 10 KB limit. Answered with 400 because 413 is not in the
    // list of status codes in requirements 13.6.
    status = 400;
    message = 'Request body is too large. The maximum size is 10 KB.';
  } else if (err && Number.isInteger(err.status) && err.status >= 400 && err.status < 500) {
    // Any other client error raised by Express or a middleware.
    status = 400;
    message = 'Bad request';
  } else {
    unexpected = true;
  }

  if (unexpected) {
    // Server-side log only. Never log the request body, headers or query string
    // (they can contain passwords or tokens).
    console.error(`Unexpected error on ${req.method} ${req.path}:`, err && err.stack ? err.stack : err);
  }

  const body = { message };
  if (errors && Object.keys(errors).length > 0) body.errors = errors;
  res.status(status).json(body);
}

module.exports = { notFoundHandler, errorHandler };
