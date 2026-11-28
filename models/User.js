const mongoose = require('mongoose');

// Simple shape check: something@something.something, no spaces.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Digits only, 7 to 15 of them (requirements 1.3).
const PHONE_PATTERN = /^\d{7,15}$/;

// `cast: false` on the text fields means a value that is not a string (a number, a boolean,
// an array, an object) is rejected instead of being quietly turned into text (requirements 1.3).
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      cast: false,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [60, 'Name must be 60 characters or fewer'],
    },

    // Stored trimmed and in lower case, so the unique index below makes the email unique
    // regardless of capital letters (requirements 1.3). The index is not a validator: a
    // duplicate is reported by MongoDB as error code 11000 when the user is saved, and the
    // signup route (task 2.2) turns that into a 409.
    email: {
      type: String,
      cast: false,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [EMAIL_PATTERN, 'Email format is invalid'],
    },

    // Holds the bcrypt HASH, never the plain password (requirements 1.4). The hashing, and the
    // "at least 8 characters" rule, belong to the signup route (task 2.2) because they apply to
    // the plain password. `select: false` keeps the hash out of every query result unless a
    // route asks for it with .select('+password') (only login does).
    password: {
      type: String,
      cast: false,
      required: [true, 'Password is required'],
      select: false,
    },

    phone: {
      type: String,
      cast: false,
      required: [true, 'Phone is required'],
      match: [PHONE_PATTERN, 'Phone must be 7 to 15 digits'],
    },

    department: {
      type: String,
      cast: false,
      required: [true, 'Department is required'],
      trim: true,
      maxlength: [60, 'Department must be 60 characters or fewer'],
    },

    role: {
      type: String,
      enum: { values: ['user', 'admin'], message: 'Role must be user or admin' },
      default: 'user',
    },

    isBlocked: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true } // createdAt, updatedAt
);

module.exports = mongoose.model('User', userSchema);
