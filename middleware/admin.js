const HttpError = require('../utils/HttpError');

// Allows only admins. It must run AFTER middleware/auth.js, which has already verified the token
// and loaded the current user, so this adds no database query:
//   router.use(auth, admin);
// The role is read from req.user (the database), never from the token.
//   401 = auth did not run (fails closed, nobody gets in by mistake), 403 = logged in but not an admin.
function admin(req, res, next) {
  if (!req.user) {
    return next(new HttpError(401, 'Authentication required'));
  }
  if (req.user.role !== 'admin') {
    return next(new HttpError(403, 'Admin access required'));
  }
  next();
}

module.exports = admin;
