const crypto = require('crypto');
const path = require('path');
const multer = require('multer');
const HttpError = require('../utils/HttpError');
const { UPLOADS_DIR, CLOUDINARY_FOLDER, getStorageMode, getCloudinary, cloudinaryPublicId } = require('../utils/files');

// Product image upload (design 5.9, requirements 2.3).
//   router.post('/', auth, uploadImage, handler)    // the file field is called "image"; it is optional
// After this middleware, req.file (if a file was sent) has `storedPath`: the value to store in the
// product's `image` field.
//
// Two storage modes (task 11.4), chosen by utils/files.js getStorageMode():
//   - local (no CLOUDINARY_* variable set, the default): exactly the original behavior. Multer saves the file
//     in public/uploads/ as <32 random hex>.<ext>, and storedPath is '/uploads/' + req.file.filename.
//   - cloudinary (all three CLOUDINARY_* variables set): Multer keeps the file in memory; only after the WHOLE
//     form was read without errors is it sent to Cloudinary with upload_stream, as campuskart/<32 random hex>.
//     storedPath is the secure https URL Cloudinary returns. Nothing is written to the local disk.
//   - incomplete (only some CLOUDINARY_* variables set): an upload is refused with a 500; it is never saved to
//     the local disk instead. A form WITHOUT a file still works.
// The same checks and limits apply in every mode.
//
// The file is stored BEFORE the route validates the other fields. So when a route fails after this middleware
// (invalid form, database error), it must delete the new image with deleteImagesQuietly([req.file.storedPath])
// from utils/files.js. This middleware itself already makes sure nothing is left when the upload is refused
// (wrong type, too large, extra file): Multer removes a file it saved to disk, and in Cloudinary mode nothing is
// sent before the whole form has passed.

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
// Cloudinary mode: the same checks and limits, but the file stays in memory (at most 2 MB) until the form is complete.
const uploadToMemory = multer({ storage: multer.memoryStorage(), fileFilter, limits: LIMITS }).single('image');

// The original error handling of a Multer failure, used in every mode.
function multerFailure(err, next) {
  // Wrong type (HttpError) and "too large" / "unexpected field" (MulterError) go to the error handler,
  // which answers with a 400 and a clear message.
  if (err instanceof HttpError || err instanceof multer.MulterError) return next(err);
  // A real server problem (disk full, no permission, ...) is a Node system error with a `syscall`:
  // it stays an unexpected 500.
  if (err && err.syscall) return next(err);
  // Anything else means the request body is not a readable multipart form (cut off, garbage, no
  // boundary). That is the sender's mistake, not a server error.
  next(new HttpError(400, 'The upload could not be read. Please send the form again.'));
}

// A server-side upload problem: the error handler answers with the standard 500 and logs only this message and
// code (never a provider message, the URL or a secret).
function storageFailure(message, code) {
  const error = new Error(message);
  error.code = code;
  return error;
}

// Sends one checked image buffer to Cloudinary. Resolves to the secure URL, or rejects. The callback can only
// settle the promise once, and a stream error is handled too.
function sendToCloudinary(cloudinary, buffer) {
  const publicId = CLOUDINARY_FOLDER + '/' + randomName();
  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };
    let stream;
    try {
      stream = cloudinary.uploader.upload_stream(
        {
          public_id: publicId, // our own random name; the user's file name is never used
          resource_type: 'image',
          overwrite: false,
          allowed_formats: ['jpg', 'png', 'webp'], // Cloudinary checks the real content as well
          timeout: 60000,
        },
        (error, result) => {
          if (error) return settle(reject, error);
          settle(resolve, result);
        }
      );
    } catch (err) {
      return settle(reject, err);
    }
    stream.on('error', (err) => settle(reject, err));
    stream.end(buffer);
  }).then(async (result) => {
    const url = result && typeof result.secure_url === 'string' ? result.secure_url : null;
    // Only a URL of our account and folder, with the expected id, is ever stored.
    if (url && cloudinaryPublicId(url) === publicId) return url;
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true }); // do not leave it behind
    } catch (err) {
      /* nothing more to do: the error below is reported */
    }
    throw storageFailure('Cloudinary returned an unexpected upload result', 'CLOUDINARY_BAD_RESULT');
  });
}

function uploadImage(req, res, next) {
  const mode = getStorageMode();

  if (mode === 'local') {
    upload(req, res, (err) => {
      if (err) return multerFailure(err, next);
      if (req.file) req.file.storedPath = '/uploads/' + req.file.filename;
      next();
    });
    return;
  }

  uploadToMemory(req, res, (err) => {
    if (err) return multerFailure(err, next);
    if (!req.file) return next(); // no image in this form: nothing to store
    const cloudinary = mode === 'cloudinary' ? getCloudinary() : null;
    if (!cloudinary) {
      // Never saved to the local disk instead: an incomplete setup must be noticed and fixed.
      req.file.buffer = undefined;
      return next(storageFailure('Image storage is not fully configured (CLOUDINARY_* variables)', 'CLOUDINARY_NOT_CONFIGURED'));
    }
    const buffer = req.file.buffer;
    req.file.buffer = undefined; // free the memory as soon as it has been handed over
    sendToCloudinary(cloudinary, buffer)
      .then((url) => {
        req.file.storedPath = url;
        next();
      })
      .catch((error) => {
        if (error && error.code === 'CLOUDINARY_BAD_RESULT') return next(error);
        // Cloudinary answers 400 when the content is not a real JPG, PNG or WEBP image: the sender's mistake.
        if (error && error.http_code === 400) {
          return next(new HttpError(400, 'The image could not be processed. Please choose a JPG, PNG or WEBP image.'));
        }
        // Anything else (no connection, timeout, wrong credentials, Cloudinary error) is a server problem: 500.
        const code = error && error.http_code ? 'CLOUDINARY_' + error.http_code : 'CLOUDINARY_UPLOAD_FAILED';
        next(storageFailure('Image upload to Cloudinary failed', code));
      });
  });
}

module.exports = uploadImage;
