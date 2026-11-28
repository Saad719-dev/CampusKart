// Seed script. Run it with:  npm run seed
// It is idempotent: running it again never creates duplicates.
// Part 1 (task 2.6): the admin account.
// Part 2 (task 3.1): the 6 default categories.
// Part 3 (task 3.10): 3 demo users and 18 demo products (images in public/demo/).
//
// Production-safe mode (task 11.4):  npm run seed:production   (node scripts/seed.js --admin-only)
// creates only the admin account and the missing categories; the demo users (public password) and the demo
// products are never created. The same restriction applies automatically whenever NODE_ENV is "production",
// so even `npm run seed` against a production database cannot create the public demo accounts.
const fs = require('fs');
const path = require('path');
// Load .env from the project root, whatever folder the script is started from.
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const connectDB = require('../config/db');
const User = require('../models/User');
const Category = require('../models/Category');
const Product = require('../models/Product');

const SALT_ROUNDS = 10;
const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The admin's e-mail and password come from the environment (ADMIN_EMAIL, ADMIN_PASSWORD) and are
// never written in the code. The User model also requires a name, phone and department, which the
// specification does not provide, so these fixed, non-secret placeholder values are used. The admin
// can change them later on the profile page.
const ADMIN_PROFILE = { name: 'Administrator', phone: '0000000000', department: 'Administration' };

// A problem the person running the script can fix (missing setting, e-mail already used, ...).
class SeedError extends Error {}

function readConfig() {
  const problems = [];
  if (!process.env.MONGO_URI || !process.env.MONGO_URI.trim()) problems.push('MONGO_URI is not set');

  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (!email) problems.push('ADMIN_EMAIL is not set');
  else if (!EMAIL_PATTERN.test(email)) problems.push('ADMIN_EMAIL is not a valid e-mail address');

  const password = process.env.ADMIN_PASSWORD || '';
  if (!password) problems.push('ADMIN_PASSWORD is not set');
  else if (password.length < MIN_PASSWORD_LENGTH) problems.push(`ADMIN_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters`);

  // Only the names of the settings are reported, never their values.
  if (problems.length > 0) throw new SeedError(problems.join('; ') + '. Check your .env file.');
  return { email, password };
}

// Creates the admin account unless an account with ADMIN_EMAIL already exists.
//  - no account with that e-mail  -> create it (role admin, not blocked, bcrypt hash of the password)
//  - already an admin             -> do nothing (the password is NOT overwritten)
//  - a normal user has that e-mail -> do nothing and report it (the user is NOT promoted to admin)
async function seedAdmin({ email, password }) {
  const existing = await User.findOne({ email }).select('role');
  if (existing) {
    if (existing.role === 'admin') {
      console.log('Admin account already exists. Nothing changed.');
      return;
    }
    throw new SeedError('A normal (non-admin) user already uses ADMIN_EMAIL. It was NOT changed or promoted. Choose a different ADMIN_EMAIL.');
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  try {
    // isBlocked is not passed: the model default (false) applies.
    await User.create({ ...ADMIN_PROFILE, email, password: passwordHash, role: 'admin' });
    console.log('Admin account created.');
  } catch (err) {
    if (!err || err.code !== 11000) throw err;
    // Another run created the same e-mail at the very same moment (the unique index stopped this one).
    const now = await User.findOne({ email }).select('role');
    if (now && now.role === 'admin') {
      console.log('Admin account already exists. Nothing changed.');
      return;
    }
    throw new SeedError('A normal (non-admin) user already uses ADMIN_EMAIL. It was NOT changed or promoted. Choose a different ADMIN_EMAIL.');
  }
}

// The 6 default categories (requirements 3.1). These names live only here and in the database: every
// page gets them from GET /api/categories, never from its own code (design 3).
const CATEGORY_NAMES = ['Books & Notes', 'Electronics', 'Stationery', 'Accessories', 'Sports', 'Other'];

// Creates each default category that does not exist yet. A category that already exists is left
// exactly as it is (no update, no new timestamps), and no other category is ever changed or deleted.
async function seedCategories() {
  // Wait until the unique index on `name` exists, so two seed runs at the same moment cannot both
  // create the same category.
  await Category.init();
  let created = 0;
  for (const name of CATEGORY_NAMES) {
    if (await Category.exists({ name })) continue;
    try {
      await Category.create({ name });
      created += 1;
    } catch (err) {
      // 11000 = another run created this category a moment ago (the unique index stopped this one).
      if (!err || err.code !== 11000) throw err;
    }
  }
  console.log(`Categories: ${created} created, ${CATEGORY_NAMES.length - created} already present.`);
}

// ---- Part 3 (task 3.10): demo users and demo products -----------------------------------------------
//
// DEMO / TESTING CREDENTIALS ONLY. These three accounts exist so the app can be shown and tried on a
// local machine. They are NOT real accounts. Every demo user logs in with the same, publicly
// documented demo password below. Never use it for a real account, and never seed these users into a
// deployment that real people use. (The admin account is different: its credentials come from .env.)
const DEMO_PASSWORD = 'DemoPass123';
const DEMO_USERS = [
  { name: 'Ayesha Khan', email: 'ayesha.khan@example.test', phone: '03001234501', department: 'Computer Science' },
  { name: 'Bilal Ahmed', email: 'bilal.ahmed@example.test', phone: '03001234502', department: 'Electrical Engineering' },
  { name: 'Sara Malik', email: 'sara.malik@example.test', phone: '03001234503', department: 'Business Administration' },
];
// 18 demo products, 3 per category, 6 per seller. `seller` is the demo user's e-mail and `image` is a file in
// public/demo/ (tracked in Git). Paths like /demo/x.svg never match the upload-file pattern in utils/files.js,
// so deleting a seeded product can never delete a demo image (design 5.9).
const DEMO_PRODUCTS = [
  // Books & Notes
  { title: 'Calculus: Early Transcendentals Textbook', description: 'Standard first-year calculus textbook. Some highlighting in the first chapters, no torn pages.', price: 1800, category: 'Books & Notes', condition: 'Used', seller: 'ayesha.khan@example.test', image: 'book.svg' },
  { title: 'Data Structures Handwritten Notes', description: 'Neat, complete notes for the whole semester with solved examples and diagrams.', price: 350, category: 'Books & Notes', condition: 'Like New', seller: 'bilal.ahmed@example.test', image: 'notes.svg' },
  { title: 'Principles of Marketing Textbook', description: 'Latest edition used for one semester. Cover in good shape.', price: 1200, category: 'Books & Notes', condition: 'Used', seller: 'sara.malik@example.test', image: 'book.svg' },
  // Electronics
  { title: 'Dell Inspiron 15 Laptop (8GB RAM, 256GB SSD)', description: 'Works well for coursework and browsing. Battery lasts about 3 hours. Charger included.', price: 45000, category: 'Electronics', condition: 'Used', seller: 'bilal.ahmed@example.test', image: 'laptop.svg' },
  { title: 'Wireless Bluetooth Headphones', description: 'Comfortable over-ear headphones with a charging cable. Bought last year, rarely used.', price: 2500, category: 'Electronics', condition: 'Like New', seller: 'sara.malik@example.test', image: 'headphones.svg' },
  { title: 'Casio fx-991ES Scientific Calculator', description: 'Allowed in most exams. All keys work and the display is clear. Cover included.', price: 1200, category: 'Electronics', condition: 'Like New', seller: 'ayesha.khan@example.test', image: 'calculator.svg' },
  // Stationery
  { title: 'Engineering Drawing Set', description: 'Compass, divider, set squares and ruler in a hard case. Complete set.', price: 900, category: 'Stationery', condition: 'New', seller: 'bilal.ahmed@example.test', image: 'pens.svg' },
  { title: 'Gel Pen Pack of 10', description: 'Ten smooth blue and black gel pens, unopened pack.', price: 250, category: 'Stationery', condition: 'New', seller: 'sara.malik@example.test', image: 'pens.svg' },
  { title: 'A4 Spiral Notebook Bundle (5 pieces)', description: 'Five 200-page A4 notebooks, never written in.', price: 400, category: 'Stationery', condition: 'New', seller: 'ayesha.khan@example.test', image: 'notes.svg' },
  // Accessories
  { title: 'Water-Resistant Laptop Backpack', description: 'Fits a 15-inch laptop, padded back, several pockets. Zips work fine.', price: 2200, category: 'Accessories', condition: 'Used', seller: 'sara.malik@example.test', image: 'backpack.svg' },
  { title: 'Analog Wrist Watch', description: 'Classic analog watch with a leather strap. New battery fitted recently.', price: 1500, category: 'Accessories', condition: 'Like New', seller: 'ayesha.khan@example.test', image: 'watch.svg' },
  { title: 'Canvas Tote Bag', description: 'Sturdy canvas bag for books and groceries. Unused.', price: 450, category: 'Accessories', condition: 'New', seller: 'bilal.ahmed@example.test', image: 'backpack.svg' },
  // Sports
  { title: 'Yonex Badminton Racket', description: 'Lightweight racket with a fresh grip and a cover. Strings in good condition.', price: 3500, category: 'Sports', condition: 'Used', seller: 'bilal.ahmed@example.test', image: 'racket.svg' },
  { title: 'Football (Size 5)', description: 'Match-size football, holds air well. Used on grass only.', price: 1100, category: 'Sports', condition: 'Like New', seller: 'ayesha.khan@example.test', image: 'ball.svg' },
  { title: 'Dumbbell Set 10kg', description: 'Pair of adjustable dumbbells with plates and collars. Good for hostel workouts.', price: 3000, category: 'Sports', condition: 'Used', seller: 'sara.malik@example.test', image: 'dumbbell.svg' },
  // Other
  { title: 'LED Study Desk Lamp', description: 'Adjustable arm, warm light, USB powered. Works perfectly.', price: 800, category: 'Other', condition: 'Like New', seller: 'sara.malik@example.test', image: 'lamp.svg' },
  { title: 'Mini Desk Organizer Box', description: 'Storage box with lid for hostel room items.', price: 950, category: 'Other', condition: 'Used', seller: 'bilal.ahmed@example.test', image: 'box.svg' },
  { title: 'Hostel Storage Box with Lid', description: 'Large plastic-wood storage box, handy for moving between hostels.', price: 600, category: 'Other', condition: 'Used', seller: 'ayesha.khan@example.test', image: 'box.svg' },
];
const DEMO_DIR = path.join(__dirname, '..', 'public', 'demo');

// Creates each demo user that does not exist yet (matched by normalized e-mail). An existing user is left
// exactly as it is: no password or profile is ever overwritten. Returns Map(email -> user _id).
async function seedDemoUsers() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, SALT_ROUNDS); // same approach as the admin seed
  const ids = new Map();
  let created = 0;
  for (const demo of DEMO_USERS) {
    const email = demo.email.trim().toLowerCase();
    let user = await User.findOne({ email }).select('_id');
    if (!user) {
      try {
        user = await User.create({ name: demo.name, email, password: passwordHash, phone: demo.phone, department: demo.department });
        created += 1;
      } catch (err) {
        // 11000 = another run created this e-mail a moment ago (the unique index stopped this one).
        if (!err || err.code !== 11000) throw err;
        user = await User.findOne({ email }).select('_id');
      }
    }
    ids.set(email, user._id);
  }
  console.log(`Demo users: ${created} created, ${DEMO_USERS.length - created} already present.`);
  return ids;
}

// Creates each demo product that does not exist yet (matched by seller + title). An existing product is
// not touched. A demo product that was deleted is simply created again. Nothing is written to public/uploads.
async function seedDemoProducts(userIds) {
  // Fail early, before writing anything, if a sample image or a category is missing.
  const missingImages = DEMO_PRODUCTS.filter((p) => !fs.existsSync(path.join(DEMO_DIR, p.image))).map((p) => p.image);
  if (missingImages.length > 0) throw new SeedError(`Sample images missing in public/demo/: ${[...new Set(missingImages)].join(', ')}.`);
  const names = (await Category.find().select('name').lean()).map((c) => c.name);
  const missingCategories = [...new Set(DEMO_PRODUCTS.map((p) => p.category))].filter((name) => !names.includes(name));
  if (missingCategories.length > 0) throw new SeedError(`Categories missing: ${missingCategories.join(', ')}.`);
  let created = 0;
  for (const demo of DEMO_PRODUCTS) {
    const seller = userIds.get(demo.seller);
    if (await Product.exists({ seller, title: demo.title })) continue;
    await Product.create({
      title: demo.title,
      description: demo.description,
      price: demo.price,
      category: demo.category,
      condition: demo.condition,
      image: `/demo/${demo.image}`,
      seller,
      status: 'available',
    });
    created += 1;
  }
  console.log(`Demo products: ${created} created, ${DEMO_PRODUCTS.length - created} already present.`);
}

// ---- Seed mode (task 11.4) ------------------------------------------------------------------------------
// full       : admin, categories, demo users, demo products (the default; local development and demos).
// admin-only : admin and categories only. Chosen by the --admin-only option (npm run seed:production) OR, as a
//              safety guard, automatically whenever NODE_ENV is "production". Any other option is refused before
//              anything is done, so a mistyped option can never fall back to the full demo seed.
const ADMIN_ONLY_OPTION = '--admin-only';

function readMode() {
  const args = process.argv.slice(2);
  const unknown = args.filter((arg) => arg !== ADMIN_ONLY_OPTION);
  if (unknown.length > 0) {
    throw new SeedError(`Unknown option(s): ${unknown.join(' ')}. The only option is ${ADMIN_ONLY_OPTION}.`);
  }
  const requested = args.includes(ADMIN_ONLY_OPTION);
  const production = (process.env.NODE_ENV || '').trim().toLowerCase() === 'production';
  return { adminOnly: requested || production, requested, production };
}

async function main() {
  try {
    const mode = readMode();
    if (mode.adminOnly) {
      const reason = mode.requested ? `the ${ADMIN_ONLY_OPTION} option` : 'NODE_ENV is "production"';
      console.log(`Admin-only mode (${reason}): only the admin account and the categories are seeded; demo users and demo products are skipped.`);
    }
    const config = readConfig();
    await connectDB(); // the project's existing connection code
    await seedAdmin(config);
    await seedCategories();
    if (mode.adminOnly) {
      console.log('Demo users and demo products: skipped (none created).');
      return; // the connection is still closed in `finally`
    }
    const userIds = await seedDemoUsers();
    await seedDemoProducts(userIds);
  } catch (err) {
    process.exitCode = 1;
    console.error(`Seed failed: ${err.message}`);
  } finally {
    // Close the connection so the script ends by itself.
    try {
      await mongoose.disconnect();
    } catch (_) {
      /* nothing more to do */
    }
  }
}

main();
