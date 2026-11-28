// Wraps an async route handler so a rejected promise (or a thrown error) is passed to
// next() and ends up in the error handler. Express 4 does not do this by itself.
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch(next);
  };
}

module.exports = asyncHandler;
