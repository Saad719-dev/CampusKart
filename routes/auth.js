const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const HttpError = require('../utils/HttpError');
const asyncHandler = require('../utils/asyncHandler');
const { isString, hasMaxLength } = require('../utils/validators');
const { authLimiter } = require('../middleware/rateLimit');
const auth = require('../middleware/auth');

const router = express.Router();

// bcrypt cost: 10 rounds is the usual default (a good balance of safety and speed).
const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
// Same rules as models/User.js (the model checks them again when the user is saved).
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\d{7,15}$/;
const EMAIL_TAKEN = 'Email is already registered';

// The login token: it holds only the user id. Everything else is loaded from the database on
// every request (design 5.1), so blocking a user takes effect immediately.
function signToken(userId) {
  return jwt.sign({ id: userId.toString() }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

// The only user fields that ever leave the server (design 4.1). Never the password hash.
function toUserResponse(user) {
  return {
    _id: user._id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    department: user.department,
    role: user.role,
    createdAt: user.createdAt,
  };
}

// Reads one text field from the request body. A missing or null value is "required"; any value
// that is not a string (number, boolean, array, object) is rejected, never converted.
function readText(input, field, label, errors) {
  const value = input[field];
  if (value === undefined || value === null) {
    errors[field] = `${label} is required`;
    return undefined;
  }
  if (!isString(value)) {
    errors[field] = `${label} must be text`;
    return undefined;
  }
  return value;
}

// Checks every signup field and collects ALL problems, so the form can show them together.
// Only the five signup fields are ever read; anything else in the body (role, isBlocked, ...)
// is ignored. Returns the clean values, or throws 400 { message, errors }.
function validateSignup(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const values = {};

  const name = readText(input, 'name', 'Name', errors);
  if (name !== undefined) {
    const trimmed = name.trim();
    if (trimmed === '') errors.name = 'Name is required';
    else if (!hasMaxLength(trimmed, 60)) errors.name = 'Name must be 60 characters or fewer';
    else values.name = trimmed;
  }

  const email = readText(input, 'email', 'Email', errors);
  if (email !== undefined) {
    const normalized = email.trim().toLowerCase();
    if (normalized === '') errors.email = 'Email is required';
    else if (!EMAIL_PATTERN.test(normalized)) errors.email = 'Email format is invalid';
    else values.email = normalized;
  }

  const password = readText(input, 'password', 'Password', errors);
  if (password !== undefined) {
    // The password is never trimmed or changed: it is hashed exactly as typed.
    if (password === '') errors.password = 'Password is required';
    else if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
    else values.password = password;
  }

  const phone = readText(input, 'phone', 'Phone', errors);
  if (phone !== undefined) {
    if (phone === '') errors.phone = 'Phone is required';
    else if (!PHONE_PATTERN.test(phone)) errors.phone = 'Phone must be 7 to 15 digits';
    else values.phone = phone;
  }

  const department = readText(input, 'department', 'Department', errors);
  if (department !== undefined) {
    const trimmed = department.trim();
    if (trimmed === '') errors.department = 'Department is required';
    else if (!hasMaxLength(trimmed, 60)) errors.department = 'Department must be 60 characters or fewer';
    else values.department = trimmed;
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return values;
}

// POST /api/auth/signup  (public; limited to 10 requests / 15 min together with login)
router.post(
  '/signup',
  authLimiter,
  asyncHandler(async (req, res) => {
    // 1. Validate everything before doing any slow or database work.
    const { name, email, password, phone, department } = validateSignup(req.body);

    // 2. Friendly early check for an email that is already registered.
    if (await User.exists({ email })) {
      throw new HttpError(409, EMAIL_TAKEN);
    }

    // 3. Hash the password. Only the hash is ever stored.
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

    // 4. Save. role and isBlocked are NOT passed, so the model's defaults apply
    //    (role "user", isBlocked false). Two signups with the same email at the same moment can
    //    both pass step 2; the unique index then rejects one of them with error code 11000.
    let user;
    try {
      user = await User.create({ name, email, password: passwordHash, phone, department });
    } catch (err) {
      if (err && err.code === 11000) throw new HttpError(409, EMAIL_TAKEN);
      throw err;
    }

    // 5. Respond with the token and the permitted user fields only.
    res.status(201).json({ token: signToken(user._id), user: toUserResponse(user) });
  })
);

// ---- Login -------------------------------------------------------------------------------

// One message for BOTH "no such email" and "wrong password", so nobody can find out which emails
// are registered (requirements 1.6).
const INVALID_CREDENTIALS = 'Invalid email or password';
const ACCOUNT_BLOCKED = 'Your account has been blocked.';
// A real bcrypt hash of a throwaway value. When the email does not exist we still run one
// bcrypt comparison against it, so "unknown email" takes as long as "wrong password" and the
// response time does not give the answer away either.
const DUMMY_HASH = bcrypt.hashSync('campuskart-timing-placeholder', SALT_ROUNDS);

// Login only needs both values to be present text. The email format and the password length are
// NOT checked here: a wrong-looking email or short password is simply "invalid credentials".
// Returns the normalised email and the password exactly as typed, or throws 400 { message, errors }.
function validateLogin(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const values = {};

  const email = readText(input, 'email', 'Email', errors);
  if (email !== undefined) {
    const normalized = email.trim().toLowerCase();
    if (normalized === '') errors.email = 'Email is required';
    else values.email = normalized;
  }

  const password = readText(input, 'password', 'Password', errors);
  if (password !== undefined) {
    if (password === '') errors.password = 'Password is required';
    else values.password = password;
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return values;
}

// POST /api/auth/login  (public; shares the 10 requests / 15 min limiter with signup)
router.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    // 1. Both fields must be present and be text (so { "$gt": "" } can never reach the query).
    const { email, password } = validateLogin(req.body);

    // 2. Find the user. The password hash is hidden by default, so ask for it explicitly.
    const user = await User.findOne({ email }).select('+password');

    // 3. Compare with bcrypt (never the plain text). An unknown email is compared against the
    //    dummy hash, so both failures cost the same time and give the same answer.
    const passwordMatches = await bcrypt.compare(password, user ? user.password : DUMMY_HASH);
    if (!user || !passwordMatches) {
      throw new HttpError(401, INVALID_CREDENTIALS);
    }

    // 4. Only after the password is verified: a blocked account is refused and gets no token.
    if (user.isBlocked) {
      throw new HttpError(403, ACCOUNT_BLOCKED);
    }

    // 5. Same response shape as signup: the token and the permitted user fields only.
    res.json({ token: signToken(user._id), user: toUserResponse(user) });
  })
);

// ---- Profile -----------------------------------------------------------------------------

// Checks the profile fields that were sent. Only name, phone and department can ever be changed
// here; nothing else in the body (email, password, role, isBlocked, _id, ...) is read, so all of
// it is ignored (requirements 1.2, 1.8). A field that is left out stays as it is; a field that is
// sent must pass the same rules as at signup (so it can never be blanked out).
// Returns an object with just the valid fields to change, or throws 400 { message, errors }.
function validateProfileUpdate(body) {
  const input = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
  const errors = {};
  const updates = {};

  if (input.name !== undefined) {
    const name = readText(input, 'name', 'Name', errors);
    if (name !== undefined) {
      const trimmed = name.trim();
      if (trimmed === '') errors.name = 'Name is required';
      else if (!hasMaxLength(trimmed, 60)) errors.name = 'Name must be 60 characters or fewer';
      else updates.name = trimmed;
    }
  }

  if (input.phone !== undefined) {
    const phone = readText(input, 'phone', 'Phone', errors);
    if (phone !== undefined) {
      if (phone === '') errors.phone = 'Phone is required';
      else if (!PHONE_PATTERN.test(phone)) errors.phone = 'Phone must be 7 to 15 digits';
      else updates.phone = phone;
    }
  }

  if (input.department !== undefined) {
    const department = readText(input, 'department', 'Department', errors);
    if (department !== undefined) {
      const trimmed = department.trim();
      if (trimmed === '') errors.department = 'Department is required';
      else if (!hasMaxLength(trimmed, 60)) errors.department = 'Department must be 60 characters or fewer';
      else updates.department = trimmed;
    }
  }

  if (Object.keys(errors).length > 0) {
    throw new HttpError(400, 'Validation failed', undefined, errors);
  }
  return updates;
}

// GET /api/auth/me  (any logged-in user) - the caller's own profile.
// `auth` has already loaded the current user from the database into req.user.
router.get('/me', auth, (req, res) => {
  res.json({ user: toUserResponse(req.user) });
});

// PUT /api/auth/me  (any logged-in user) - change name, phone and/or department.
// Which account is updated is decided only by the token (req.user), never by the request body.
router.put(
  '/me',
  auth,
  asyncHandler(async (req, res) => {
    // 1. Keep only the valid, permitted fields (or fail with 400).
    const updates = validateProfileUpdate(req.body);

    // 2. Nothing to change (empty body, or only ignored fields): return the profile as it is.
    if (Object.keys(updates).length === 0) {
      return res.json({ user: toUserResponse(req.user) });
    }

    // 3. Update exactly those fields with $set; the model's validators run again on them.
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!user) {
      // the account was deleted a moment ago
      throw new HttpError(401, 'Invalid or expired token');
    }

    res.json({ user: toUserResponse(user) });
  })
);

module.exports = router;
