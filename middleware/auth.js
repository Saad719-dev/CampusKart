const jwt = require('jsonwebtoken');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const { isValidObjectId } = require('../utils/validators');

// "Authorization: Bearer <token>" (the word Bearer is not case-sensitive, exactly one token).
const BEARER_PATTERN = /^Bearer\s+(\S+)$/i;

// Protects a route (design 5.1). On success `req.user` is the CURRENT user document from MongoDB.
//   router.get('/me', auth, handler)
//
// The token only proves WHO the caller is (it holds just the user id). The user, their role and
// their blocked flag are read from the database on every request and never from the token, so
// blocking a user, deleting a user or changing a role takes effect immediately, even for a token
// that was issued earlier.
//
// 401 = not logged in (no token, bad token, expired token, user no longer exists).
// 403 = logged in, but the account is blocked (requirements 1.7).
const auth = asyncHandler(async (req, res, next) => {
  // 1. Read the token from the header.
  const header = req.headers.authorization;
  if (!header) {
    throw new HttpError(401, 'Authentication required');
  }
  const match = BEARER_PATTERN.exec(header);
  if (!match) {
    throw new HttpError(401, 'Authentication required');
  }

  // 2. Verify the signature and expiry. Only HS256 (what login and signup use) is accepted, so a
  //    token cannot pick a weaker or different algorithm. The reason for a failure is not revealed.
  let payload;
  try {
    payload = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (err) {
    throw new HttpError(401, 'Invalid or expired token');
  }

  // 3. The payload must be an object holding a well-formed user id.
  if (!payload || typeof payload !== 'object' || !isValidObjectId(payload.id)) {
    throw new HttpError(401, 'Invalid or expired token');
  }

  // 4. Load the current user. The password hash is not selected (select: false in the model).
  //    A database failure is not caught here: it becomes a 500, never a misleading 401.
  const user = await User.findById(payload.id);
  if (!user) {
    throw new HttpError(401, 'Invalid or expired token');
  }

  // 5. A blocked user is refused on every request, whatever token they hold.
  if (user.isBlocked) {
    throw new HttpError(403, 'Your account has been blocked.');
  }

  req.user = user;
  next();
});

module.exports = auth;
