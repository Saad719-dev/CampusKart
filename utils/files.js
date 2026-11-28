const fs = require('fs');
const path = require('path');

// The folder for images uploaded while the app runs. `public/` is served as static files, so a file
// here can be opened in the browser as /uploads/<name>. (The tracked sample images of the seed script
// live in public/demo/, a different folder, and are never touched here.)
const UPLOADS_DIR = path.join(__dirname, '..', 'public', 'uploads');

// The ONLY paths this file will ever delete (design 5.9):  /uploads/<32 lowercase hex characters>.<jpg|png|webp>
// That is exactly the shape of the names given by middleware/upload.js (crypto.randomBytes(16).toString('hex')).
// Everything else is ignored: the placeholder (/img/placeholder.png), the sample images (/demo/...),
// "../" tricks, other folders, other file types, absolute paths and anything that is not text.
const IMAGE_PATH_PATTERN = /^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/;

// Deletes one uploaded image, given the path stored in the database (for example /uploads/ab12....jpg).
// Resolves to true if the file was deleted, and to false if nothing was deleted: the path is not an upload path,
// or the file is already gone (a missing file is not an error). It rejects only when the file exists but cannot
// be removed (for example a permission problem); use deleteImagesQuietly when a failure must not matter.
//
// Never call this inside a database transaction callback: the callback can be retried or rolled back,
// and a deleted file cannot be brought back. Delete files only AFTER the transaction has committed.
async function deleteImage(imagePath) {
  if (typeof imagePath !== 'string' || !IMAGE_PATH_PATTERN.test(imagePath)) return false;

  // The pattern leaves no "/", "\" or ".." in the name; building the path from the file name alone,
  // inside the uploads folder, and checking the result keeps it that way.
  const filePath = path.join(UPLOADS_DIR, path.basename(imagePath));
  if (path.dirname(filePath) !== UPLOADS_DIR) return false;

  try {
    await fs.promises.unlink(filePath);
    return true;
  } catch (err) {
    if (err && err.code === 'ENOENT') return false; // already gone
    throw err;
  }
}

// Deletes several images and NEVER throws, because after a successful database commit the request
// must still succeed (design 5.9). Accepts a list of paths (or a single path); anything that is not an
// upload path is ignored. A file that could not be removed is only logged, by file name and error code
// (never the full path, or the error message, which contains it); the leftover file is harmless.
async function deleteImagesQuietly(imagePaths) {
  const list = Array.isArray(imagePaths) ? imagePaths : [imagePaths];
  for (const imagePath of list) {
    try {
      await deleteImage(imagePath);
    } catch (err) {
      // Only a path that passed the pattern can fail here, so its file name is safe to print.
      const code = (err && err.code) || 'error';
      console.error(`Could not delete image file ${path.basename(String(imagePath))} (${code})`);
    }
  }
}

module.exports = {
  UPLOADS_DIR,
  deleteImage,
  deleteImagesQuietly,
};
