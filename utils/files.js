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

// ---- Cloudinary (task 11.4, optional deployment) ----------------------------------------------------
// When the three variables below are all set, uploads go to Cloudinary instead of public/uploads/ (see
// middleware/upload.js). When none is set, everything works exactly as before, with the local disk. When only
// some are set, the configuration is incomplete: uploads are refused (never silently saved to the disk) and
// Cloudinary images are not deleted. The values are secrets: they are read here and never logged.
const CLOUDINARY_VARIABLES = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
// Every image uploaded by this app gets the public id  campuskart/<32 lowercase hex characters>.
const CLOUDINARY_FOLDER = 'campuskart';

function readCloudinaryVariables() {
  return CLOUDINARY_VARIABLES.map((name) => (typeof process.env[name] === 'string' ? process.env[name].trim() : ''));
}

// 'cloudinary' (all three set), 'local' (none set) or 'incomplete' (only some set).
function getStorageMode() {
  const set = readCloudinaryVariables().filter((value) => value !== '').length;
  if (set === CLOUDINARY_VARIABLES.length) return 'cloudinary';
  if (set === 0) return 'local';
  return 'incomplete';
}

// The configured Cloudinary SDK (v2 API), or null when Cloudinary is not fully configured. The package is only
// loaded when it is needed, so the local mode never touches it. It is configured again only when a value changed.
let configuredWith = null;
function getCloudinary() {
  if (getStorageMode() !== 'cloudinary') return null;
  const [cloudName, apiKey, apiSecret] = readCloudinaryVariables();
  const { v2: cloudinary } = require('cloudinary');
  const signature = cloudName + '\n' + apiKey + '\n' + apiSecret;
  if (configuredWith !== signature) {
    cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
    configuredWith = signature;
  }
  return cloudinary;
}

function escapeForRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The public id (for example "campuskart/3f9a...e1") of an image URL that belongs to OUR Cloudinary account and the
// campuskart folder, or null for anything else. Accepted shape (an optional version segment, nothing else):
//   https://res.cloudinary.com/<our cloud name>/image/upload/[v<digits>/]campuskart/<32 hex>.<jpg|png|webp>
// Placeholders, demo images, other accounts, other folders, transformations, query strings and "../" never match.
function cloudinaryPublicId(imageUrl) {
  if (typeof imageUrl !== 'string') return null;
  const [cloudName] = readCloudinaryVariables();
  if (!cloudName) return null;
  const pattern = new RegExp(
    '^https://res\\.cloudinary\\.com/' + escapeForRegex(cloudName) + '/image/upload/(?:v\\d+/)?(' + CLOUDINARY_FOLDER + '/[a-f0-9]{32})\\.(?:jpg|png|webp)$'
  );
  const match = pattern.exec(imageUrl);
  return match ? match[1] : null;
}

// Deletes one uploaded image, given the value stored in the database: a local path such as /uploads/ab12....jpg,
// or (Cloudinary mode) the secure URL of an image in our campuskart folder. Resolves to true if the image was
// deleted, and to false if nothing was deleted: the value is neither of those shapes, or the image is already
// gone (a missing image is not an error). It rejects only when the image exists but cannot be removed (for
// example a permission problem, or Cloudinary refuses or cannot be reached); use deleteImagesQuietly when a
// failure must not matter.
//
// Never call this inside a database transaction callback: the callback can be retried or rolled back,
// and a deleted image cannot be brought back. Delete images only AFTER the transaction has committed.
async function deleteImage(imagePath) {
  if (typeof imagePath !== 'string') return false;

  if (IMAGE_PATH_PATTERN.test(imagePath)) {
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

  const publicId = cloudinaryPublicId(imagePath);
  if (!publicId) return false;
  const cloudinary = getCloudinary();
  if (!cloudinary) return false; // Cloudinary is not (fully) configured: nothing can be deleted there
  const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image', invalidate: true });
  if (result && result.result === 'ok') return true;
  if (result && result.result === 'not found') return false; // already gone
  const error = new Error('Cloudinary did not delete the image');
  error.code = 'CLOUDINARY_DESTROY_FAILED';
  throw error;
}

// A short, safe name for a log line: the file name of a local path, or the public id of a Cloudinary image.
// Never the full URL (it contains the account name) and never a provider error message.
function logName(imagePath) {
  return cloudinaryPublicId(imagePath) || path.basename(String(imagePath));
}

// Deletes several images and NEVER throws, because after a successful database commit the request
// must still succeed (design 5.9). Accepts a list of paths (or a single path); anything that is not an
// upload path or one of our Cloudinary images is ignored. An image that could not be removed is only logged,
// by file name (or public id) and error code (never the full path or URL, or the error message, which can contain
// it); the leftover image is harmless.
async function deleteImagesQuietly(imagePaths) {
  const list = Array.isArray(imagePaths) ? imagePaths : [imagePaths];
  for (const imagePath of list) {
    try {
      await deleteImage(imagePath);
    } catch (err) {
      // Only a value that passed one of the patterns can fail here, so its short name is safe to print.
      const code = (err && (err.code || err.http_code)) || 'error';
      console.error(`Could not delete image file ${logName(imagePath)} (${code})`);
    }
  }
}

module.exports = {
  UPLOADS_DIR,
  CLOUDINARY_FOLDER,
  getStorageMode,
  getCloudinary,
  cloudinaryPublicId,
  deleteImage,
  deleteImagesQuietly,
};
