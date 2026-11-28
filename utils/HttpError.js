// An error that carries an HTTP status code. Routes throw it; middleware/errorHandler.js
// turns it into a JSON response.
//   new HttpError(409, 'This item has already been sold', 'ALREADY_SOLD')
//   new HttpError(400, 'Validation failed', undefined, { title: 'Title is required' })
// `code` is an internal marker for server code (never sent to the client).
// `errors` is an optional { field: message } map for form validation (sent as `errors`).
class HttpError extends Error {
  constructor(status, message, code, errors) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    if (code !== undefined) this.code = code;
    if (errors !== undefined) this.errors = errors;
  }
}

module.exports = HttpError;
