const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const HttpError = require('../utils/HttpError');
const { UPLOADS_DIR } = require('../utils/files');

// Product image upload (design 5.9, requirements 2.3).
//   router.post('/', auth, uploadImage, handler)    // the file field is called "image"; it is optional
// After this middleware, req.file (if a file was sent) has `storedPath`: the value to store in the
// product's `image` field. Multer saves the file in public/uploads/ as <32 random hex>.<ext>, and storedPath is
// '/uploads/' + req.file.filename.
//
// The file is saved BEFORE the route validates the other fields. So when a route fails after this middleware
// (invalid form, database error), it must delete the new file with deleteImagesQuietly([req.file.storedPath])
// from utils/files.js. When the upload itself is refused (wrong type, too large, extra file), Multer removes any
// file it had already saved, so nothing is left behind.

const MAX_FILE_SIZE = 2 * 1024 * 1024; // 2 MB
const TYPE_ERROR = 'Only JPG, PNG or WEBP images are allowed.';

// Both the file extension AND the MIME type must be allowed, and they must belong together
// (a .png file must say image/png). Anything else is refused.
const MIME_BY_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};
// The extension a file is SAVED with, chosen from its (already checked) MIME type, so every stored
// name matches the pattern that deleteImage accepts. A .jpeg upload is saved as .jpg.
const SAVED_EXTENSION = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function randomName() {
  return crypto.randomBytes(16).toString('hex');
}

const storage = multer.diskStorage({
  // A text path: Multer creates the folder if it does not exist when the app starts.
  destination: UPLOADS_DIR,
  // The name is 32 random hex characters plus the saved extension. The name the user's computer
  // gave the file is never used, so it cannot cause a path trick or overwrite another file.
  filename: (req, file, cb) => {
    cb(null, randomName() + SAVED_EXTENSION[file.mimetype]);
  },
});

function fileFilter(req, file, cb) {
  const extension = path.extname(file.originalname).toLowerCase();
  if (MIME_BY_EXTENSION[extension] !== file.mimetype) {
    return cb(new HttpError(400, TYPE_ERROR));
  }
  cb(null, true);
}

// Limits for the whole form (task 10.2). The product form sends 5 text fields (title, description, price, category,
// condition) and at most 1 file, so these leave room while stopping huge or endless forms. A form over a limit is
// refused with 400 (a MulterError) and Multer removes any file it had already saved.
const LIMITS = {
  fileSize: MAX_FILE_SIZE, // 2 MB per image
  files: 1, // one image at most
  fields: 10, // text fields
  fieldSize: 10 * 1024, // 10 KB per text field (the longest field, description, is at most 1000 characters)
  parts: 12, // text fields + files together
};

const upload = multer({ storage, fileFilter, limits: LIMITS }).single('image');

function uploadImage(req, res, next) {
  upload(req, res, (err) => {
    if (err) {
      // Wrong type (HttpError) and "too large" / "unexpected field" (MulterError) go to the error handler,
      // which answers with a 400 and a clear message.
      if (err instanceof HttpError || err instanceof multer.MulterError) return next(err);
      // A real server problem (disk full, no permission, ...) is a Node system error with a `syscall`:
      // it stays an unexpected 500.
      if (err.syscall) return next(err);
      // Anything else means the request body is not a readable multipart form (cut off, garbage, no
      // boundary). That is the sender's mistake, not a server error.
      return next(new HttpError(400, 'The upload could not be read. Please send the form again.'));
    }
    if (req.file) req.file.storedPath = '/uploads/' + req.file.filename;
    next();
  });
}

module.exports = uploadImage;
