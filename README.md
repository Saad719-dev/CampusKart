# CampusKart

## Overview

CampusKart is a university-student marketplace where students buy and sell used or new items — books, electronics, stationery, accessories, sports gear and more. Students list items with optional photos, search and filter them, add them to a personal cart and place pay-at-campus-pickup orders. Sellers accept, reject and complete those orders. Two AI features use Google Gemini on the backend: a description generator for new listings and a shopping assistant that understands English and Roman Urdu. An admin panel manages users, products, orders and categories.

Built with Node.js, Express 4, MongoDB Atlas (Mongoose 9) and a plain HTML / CSS / JavaScript frontend with Bootstrap 5. One server handles both the web pages and the API (no separate frontend build step).

---

## Features and roles

### Roles

| Role | Who | Can do |
|---|---|---|
| **Visitor** | Not logged in | Browse, search, filter and sort products; open product pages; use the AI shopping assistant; sign up or log in. |
| **User** (buyer + seller) | Any logged-in account with role `user` | Everything a visitor can, plus: sell items (add, edit, delete, mark as sold), generate a description with AI, keep a personal cart, place orders, see My Orders and Incoming Orders, accept / reject / complete orders on their own items, edit their profile. |
| **Admin** | Account created by the seed script from `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Dashboard statistics; list, search, block, unblock and delete users; list and delete any product; list all orders and resolve stuck orders; add, rename and delete categories; use the AI description API; edit their own profile. An admin **cannot** create listings, place orders, use a cart or edit another user's listing. |

### Main features

- **Accounts:** signup and login with JWT (7-day expiry), bcrypt-hashed passwords, profile editing. Blocked accounts are refused on every protected request.
- **Listings:** title, description, price, category, condition (New, Like New, Used) and an optional image; the seller can edit an available listing, delete it or mark it as sold.
- **Browse:** keyword search in titles and descriptions, filters (category, condition, min and max price), sorting (latest, price low–high, price high–low) and pagination. Only `available` products of non-blocked sellers are shown publicly.
- **Category icon system:** every category tile on the homepage and every row in the admin categories table shows a matching outline icon. Icons are derived automatically from the category name by `public/js/category-icons.js` — they are **not stored in the database**. Adding or renaming a category immediately produces the right icon (see "Dynamic Category Icon System" below).
- **Cart:** stored in the browser, one key per account (`campuskart_cart_<userId>`), at most 20 items; items that became sold or unavailable are flagged at checkout.
- **Orders:** checkout creates one `Pending` order per cart item (pay at pickup). The seller can move an order `Pending → Accepted` or `Pending → Rejected`, and `Accepted → Completed`. Accepting marks the product as sold in a single transaction, so it can never be sold twice. Phone numbers are shared between buyer and seller only on `Accepted` and `Completed` orders.
- **AI description generator:** on the Add Product page, Gemini drafts a short, honest 2–3 sentence description from the title (and optional category, condition and price); the seller can edit it. If Gemini is unavailable, the description can be written by hand.
- **AI shopping assistant:** a chat widget on every page. Gemini turns the message into a category, keyword and maximum price; the server validates those and searches the database; a plain keyword fallback is used when Gemini is unavailable or returns nothing useful. Products always come from the database — the AI never invents listings.
- **Admin panel:** blocking a seller hides their listings without changing any product or order. An `Accepted` order whose seller is blocked is flagged "Needs admin action"; the admin can resolve it as `Completed` or `Rejected`.
- **UI/UX redesign:** a purple / indigo / lavender design theme across the whole site, responsive at 320–1440 px, with a redesigned AI assistant chat window, navbar icons, category tile icons and consistent product card images (`object-fit: contain`).
- **Security:** Helmet security headers and CSP, rate limits, server-side validation of every input, escaped output in the frontend, secrets only in `.env`.

### Images and uploads

- **Uploaded images:** JPG, PNG or WEBP only (extension and MIME type must match), at most **2 MB**, one image per product. Saved in `public/uploads/` with a random 32-hex-character name, never the original file name. Served at `/uploads/<name>`.
- **Deleting images:** an uploaded image is deleted only after the database change has committed. A helper in `utils/files.js` accepts only `/uploads/<random>.ext` paths and ignores everything else.
- **Placeholder:** products without an image show `/img/placeholder.png`; it is never deleted.
- **Demo images:** seeded demo products use the sample SVG files in `public/demo/`; they are tracked in Git and never deleted by the app.

---

## Dynamic Category Icon System

Icons for category tiles and the admin category table are computed automatically — no icon is stored in the database or hard-coded in HTML.

### How it works

The shared script `public/js/category-icons.js` holds the entire engine and is the **single source of truth** for icon assignment. It is loaded on the homepage (`index.html`) before `home.js` and on the admin categories page before `admin-categories.js`.

```
CategoryIcons.resolve("Books & Notes")  → "bookOpen"
CategoryIcons.html("Kitchen")           → <svg …>…</svg>   (22 × 22 px)
CategoryIcons.explain("Table Tennis")   → { key: "tableTennis", term: "table tennis", tier: "exact", score: 3640 }
```

### Matching pipeline

1. **Normalise** — lower-case, strip accents, remove punctuation, split on `&` / `and` / `or` / `,` / `/` into clauses, reduce plurals (`Accessories → accessory`, `Batteries → battery`, etc.).
2. **Exact rule match** — 142 rule groups, 2 029 terms after normalisation. Each term is a word or a phrase (e.g. `table tennis`). Every token is checked; the best-scoring match wins.
3. **Scoring** — 3 000 for an exact token match, +300 per word in the phrase (a two-word phrase beats a matching single word), +40 when the matching token is the main word of its clause (so "Sports Shoes" → shoe), −6 per token position after the first (the first clause wins: "Books & Notes" → book), −5 000 for a `~` general term (so "Phone Accessories" → phone, not bag).
4. **Typo tolerance** — if no rule scores above 0, words of 8+ characters are checked with one-error Damerau–Levenshtein matching (`Stationary` → stationery, `Electornics` → electronics).
5. **Partial / prefix match** — recognises words still being typed ("Kitche" → kitchen, "Stationar" → stationery), and words embedded in longer ones ("Bookstore" → library).
6. **Fallback** — if nothing matches, the generic tag icon is returned. It is clean and consistent; no broken or undefined icons are ever shown.
7. **Cache** — results are memoised (LRU-limited to 800 entries), so the homepage and the admin table never recompute the same name twice per page load.

### Icon coverage (142 icons)

| Group | Example icons |
|---|---|
| Shopping and fashion | bag, cart, backpack, shirt, shoe, glasses, gem, wallet, umbrella, hat, watch, luggage |
| Books, study and office | bookOpen, book, notebook, fileText, graduation, library, pencil, pen, ruler, compass, calculator, flask, microscope, atom, globe, code, cpu, palette, brush, scissors, paperclip |
| Electronics | laptop, smartphone, tablet, monitor, keyboard, mouse, headphones, speaker, camera, tv, gamepad, plug, battery, hardDrive, printer, wifi, mic, video, lightbulb, zap |
| Furniture and home | sofa, armchair, chair, desk, bed, lamp, bookshelf, wardrobe, fan, snowflake, flame, home, building, bucket, key, washingMachine, microwave, refrigerator |
| Kitchen and food | utensils, cookingPot, coffee, cupSoda, cake, apple, pizza |
| Sports and transport | dumbbell, trophy, medal, bike, motorbike, car, bus, helmet, truck, plane, tent, mountain, waves, target, tableTennis, tennis, racket, cricket, soccer, basketball |
| Music and entertainment | music, guitar, piano, drum, film, ticket, blocks, dice |
| Health and beauty | heartPulse, pill, stethoscope, thermometer, sparkles, lipstick, spray, droplet, shield, heart, baby, paw |
| General | gift, package, tag, grid, percent, coins, wrench, hammer, leaf, flower, megaphone, calendar, clock, mapPin, star, recycle |

### Admin live preview

While an admin types a new category name in the add field or the rename input, an icon preview appears and updates on every keystroke. This uses the same resolver, so the saved category and the preview always show the same icon.

### Key design decisions

- **Icons are not stored** in the `Category` model or anywhere in the database. The resolver is deterministic: the same name always produces the same icon, on the homepage, in the admin table and in the live preview.
- **Unlimited categories** are supported automatically. Any name that matches a rule group gets an appropriate icon; anything else gets the generic tag icon.
- **Renaming** a category (which the app only allows when no products use it) immediately gives it a new icon on the next page load.
- **Safety** — the category name is never placed inside the SVG markup. All paths come from the registry in `category-icons.js`.

### Automated tests

`tests/category-icons.test.js` — plain Node, no dependencies, runs with `node tests/category-icons.test.js`.

| Check type | Count |
|---|---|
| Named category expectations | 411 |
| Singular / plural invariance pairs | 12 |
| Case / spacing / punctuation / accent variants | 96 |
| Hostile inputs (null, undefined, XSS strings, prototype words, 5 000-char strings) | 24 |
| Registry integrity (markup, label, reachability, no SVG injection) | per icon (142) |
| Rule consistency (every term gives its own icon) | per term (2 029) |
| Speed (3 000 names) | ≤ 70 ms |

**Last run:** 1 758 assertions, 0 failed.

### Limitations

- Very short prefixes ("Lap", "Stat", under 5 characters) fall back to the tag icon. Longer prefixes ("Lapto", "Stationar") resolve correctly.
- Some niche names ("Curtains", "Belts", "Binoculars", "Origami") fall back to `home` or `tag` because no specific term covers them.

---

## Prerequisites

- **Node.js 20.19 or newer** (Mongoose 9.13 requires Node 20.19+, Multer 2 requires 10.16+).
- **A MongoDB Atlas cluster.** Atlas is required: accepting an order, marking a product as sold, deleting a product and several admin operations use MongoDB **transactions**, which need a replica set. Free-tier Atlas clusters are replica sets. In Atlas, allow your IP address under **Network Access**.
- **A Google Gemini API key** for the two AI features (the rest of the site works without it).

### Package versions

| Package | Final version | Note |
|---|---:|---|
| `express` | 4.22.3 | Express 5 is not used |
| `mongoose` | 9.13.4 | Provides transactions on Atlas replica sets |
| `mongodb` | 7.9.1 | Mongoose nested MongoDB driver |
| `dotenv` | 16.6.1 | |
| `cors` | 2.8.6 | |
| `bcryptjs` | 2.4.3 | |
| `jsonwebtoken` | 9.0.3 | |
| `multer` | 2.5.0 | |
| `helmet` | 8.3.0 | |
| `express-rate-limit` | 7.5.1 | Compatible with Express 4 |
| `@google/genai` | 1.52.0 | Gemini SDK |
| `nodemon` (dev) | 3.1.11 | Used by `npm run dev` |

---

## Installation and setup

Follow these steps in order: **install → configure `.env` → seed → run**.

1. **Get the code** and open a terminal in the project folder (the folder that contains `package.json`).
2. **Install the dependencies:**
   ```bash
   npm install
   ```
3. **Configure `.env`:** copy `.env.example` to a new file named `.env` in the same folder and fill in your own values (see "Environment variables" below). `.env` is git-ignored; never commit it.
4. **Seed the database** (admin account, the 6 default categories, the demo users and the demo products):
   ```bash
   npm run seed
   ```
   It is safe to run again; it only adds missing records (see "Demo Data, Accounts and Reset").
5. **Run the application** (`npm start` or `npm run dev`) and open <http://localhost:5000>.

---

## Environment variables

All variables are listed, without values, in `.env.example`.

| Variable | Required | Purpose |
|---|---|---|
| `PORT` | No | Port the server listens on (default `5000`). |
| `MONGO_URI` | **Yes** | MongoDB Atlas connection string, including the database name. |
| `JWT_SECRET` | **Yes** | Long random secret used to sign login tokens. |
| `JWT_EXPIRES_IN` | No | Token lifetime (default `7d`). |
| `GEMINI_API_KEY` | For AI | Google Gemini API key (backend only). |
| `GEMINI_MODEL` | For AI | Gemini model name. Can be changed without code edits. |
| `ADMIN_EMAIL` | For the seed | E-mail of the admin account created by `npm run seed`. |
| `ADMIN_PASSWORD` | For the seed | Password of that admin account (at least 8 characters). |

- The server **refuses to start** if `MONGO_URI` or `JWT_SECRET` is missing; it prints the names of the missing variables (never their values).
- If `GEMINI_API_KEY` or `GEMINI_MODEL` is missing or Gemini fails, the description generator prompts the seller to write by hand and the assistant falls back to keyword search; the rest of the site keeps working.

---

## Running the application

| Command | What it runs |
|---|---|
| `npm start` | `node server.js` |
| `npm run dev` | `nodemon server.js` (restarts on file save; type `rs` + Enter to restart manually) |
| `npm run seed` | `node scripts/seed.js` (seeds admin, categories, demo users and products) |
| `npm test` | Runs the category icon regression suite |
| `npm run check:js` | Checks project JavaScript files for syntax errors |

The category icon suite and JavaScript syntax check require no database or Gemini credentials.

### Final verification status

Latest repository checks:

- `npm test`: 1,758 checks passed, 0 failed.
- `npm run check:js`: 52 JavaScript files checked, 0 syntax failures.
- `npm audit`: 0 vulnerabilities.
- `npm audit --omit=dev`: 0 vulnerabilities.
- Isolated MongoDB transaction and Express startup checks passed using a temporary database.

Gemini was not live-tested, browser workflows were not comprehensively automated, and no penetration test or production security certification was performed.

When the server prints `Connected to MongoDB` and `Server running on port 5000`, open **<http://localhost:5000>**. Admin pages are under `/admin/dashboard.html` (log in with the admin account first). `GET /api/health` answers `{ "status": "OK" }`.

---

## Project structure

```
CampusKart/
├── server.js
├── package.json
├── .env                           ← never committed
├── .env.example
├── .gitignore
├── README.md
├── config/
│   └── db.js
├── models/
│   ├── User.js
│   ├── Product.js
│   ├── Order.js
│   └── Category.js
├── routes/
│   ├── auth.js
│   ├── products.js
│   ├── orders.js
│   ├── categories.js
│   ├── ai.js
│   └── admin.js
├── middleware/
│   ├── auth.js
│   ├── admin.js
│   ├── upload.js
│   ├── rateLimit.js
│   └── errorHandler.js
├── utils/
│   ├── gemini.js
│   ├── escapeRegex.js
│   ├── asyncHandler.js
│   ├── validators.js
│   ├── HttpError.js
│   ├── transaction.js
│   ├── files.js
│   └── blockedSellers.js
├── scripts/
│   └── seed.js
├── tests/
│   └── category-icons.test.js     ← plain Node regression tests
└── public/
    ├── css/
    │   └── style.css              ← shared design system (Bootstrap extended)
    ├── img/
    │   └── placeholder.png
    ├── demo/                      ← tracked sample SVG images for seeded products
    ├── uploads/                   ← git-ignored; user-uploaded images at runtime
    ├── js/
    │   ├── category-icons.js      ← shared icon engine (homepage + admin)
    │   ├── home.js
    │   ├── layout.js              ← navbar, footer, AI chat widget loader
    │   ├── chatbot.js             ← AI chat widget
    │   ├── ui.js
    │   ├── api.js
    │   ├── auth.js
    │   ├── cart.js
    │   ├── cart-page.js
    │   ├── checkout.js
    │   ├── products.js
    │   ├── product.js
    │   ├── add-product.js
    │   ├── my-listings.js
    │   ├── my-orders.js
    │   ├── incoming-orders.js
    │   └── profile.js
    ├── admin/
    │   ├── dashboard.html
    │   ├── users.html
    │   ├── products.html
    │   ├── orders.html
    │   ├── categories.html
    │   └── js/
    │       ├── admin-dashboard.js
    │       ├── admin-users.js
    │       ├── admin-products.js
    │       ├── admin-orders.js
    │       └── admin-categories.js  ← includes icon preview and icons in rows
    ├── index.html
    ├── login.html
    ├── signup.html
    ├── products.html
    ├── product.html
    ├── cart.html
    ├── checkout.html
    ├── my-listings.html
    ├── my-orders.html
    ├── incoming-orders.html
    ├── add-product.html
    ├── profile.html
    └── 404.html
```

---

## Demo Data, Accounts and Reset

### Seed command

```bash
npm run seed
```

Creates (idempotent — only adds missing records):
- The **admin account** from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`.
- The **6 default categories**: Books & Notes, Electronics, Stationery, Accessories, Sports, Other.
- **3 demo user accounts** (see below).
- **18 realistic demo products**, with sample images from `public/demo/`.

Running the seed again on unchanged data creates no duplicates.

### Demo accounts

| Name | E-mail | Role |
|---|---|---|
| Ayesha Khan | `ayesha.khan@example.test` | `user` |
| Bilal Ahmed | `bilal.ahmed@example.test` | `user` |
| Sara Malik | `sara.malik@example.test` | `user` |

Shared demo password: `DemoPass123`

The admin account is whatever you set in `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your `.env`. Never write admin credentials into this file.

### Full database reset

> **WARNING: permanently deletes all accounts, products, categories and order history.**

1. Stop the server (`Ctrl+C`).
2. In MongoDB Atlas, delete the application database or its collections (`users`, `products`, `orders`, `categories`).
3. Delete every file in `public/uploads/` except `.gitkeep`.
4. Run `npm run seed`.
5. Start the server (`npm run dev`). Rate-limit counters reset on restart.
6. Clear the browser's site storage for `localhost:5000` (DevTools → Application → Storage → Clear site data) so old carts are removed.

---

## API reference

Base path: `/api`. Bodies are JSON, except creating or editing a product, which use `multipart/form-data` (file field `image`).

Protected routes require `Authorization: Bearer <token>`. Errors are JSON `{ "message": "..." }`, plus `"errors": { "field": "message" }` for validation (400). Status codes: 400, 401, 403, 404, 409, 429, 502, 500.

### Health

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |

### Auth

| Method | Path | Access |
|---|---|---|
| POST | `/api/auth/signup` | Public |
| POST | `/api/auth/login` | Public |
| GET | `/api/auth/me` | User |
| PUT | `/api/auth/me` | User |

### Categories

| Method | Path | Access |
|---|---|---|
| GET | `/api/categories` | Public |

### Products

| Method | Path | Access |
|---|---|---|
| GET | `/api/products` | Public |
| GET | `/api/products/mine` | User |
| GET | `/api/products/:id` | Public |
| POST | `/api/products` | User (not admin) |
| PUT | `/api/products/:id` | Owner (admin refused) |
| DELETE | `/api/products/:id` | Owner or Admin |
| PUT | `/api/products/:id/sold` | Owner (admin refused) |

### Orders

| Method | Path | Access |
|---|---|---|
| POST | `/api/orders` | User (not admin) |
| GET | `/api/orders/mine` | User |
| GET | `/api/orders/incoming` | User |
| PUT | `/api/orders/:id/status` | Seller |

### AI

| Method | Path | Access |
|---|---|---|
| POST | `/api/ai/description` | User |
| POST | `/api/ai/assistant` | Public |

### Admin

All admin routes require the `admin` role; any other account gets 403.

| Method | Path |
|---|---|
| GET | `/api/admin/stats` |
| GET | `/api/admin/users` |
| PUT | `/api/admin/users/:id/block` |
| DELETE | `/api/admin/users/:id` |
| GET | `/api/admin/products` |
| GET | `/api/admin/orders` |
| PUT | `/api/admin/orders/:id/resolve` |
| GET | `/api/admin/categories` |
| POST | `/api/admin/categories` |
| PUT | `/api/admin/categories/:id` |
| DELETE | `/api/admin/categories/:id` |

---

## Rate limits

| Limiter | Routes | Limit |
|---|---|---|
| General | Every `/api` request | 300 requests / 15 min |
| Auth | `POST /api/auth/login` and `/api/auth/signup` | 10 requests / 15 min |
| AI assistant | `POST /api/ai/assistant` | 20 requests / 10 min |
| AI description | `POST /api/ai/description` | 10 requests / 10 min |

Counters are in-memory per IP and reset when the server restarts. When a limit is hit, the API answers **429**. Plan tests so the 429 check runs last; then restart the server (`rs` in nodemon) before continuing.

---

## AI Shopping Assistant

`POST /api/ai/assistant` sends the student's message to Gemini, which returns three search filters: `category`, `keyword` and `maxPrice`. Gemini never sees or returns database data. The pipeline:

1. Message is validated (1–300 characters).
2. Gemini's JSON answer is validated field by field. Invalid values become `null`.
3. Main query: `available` products of non-blocked sellers, filtered by category, keyword and max price.
4. Retry without keyword if the main query returns nothing.
5. Keyword fallback if Gemini returned nothing useful.
6. Response: `{ reply, interpreted, products, usedFallback }`, at most 8 products.

The AI description generator sends a title (and optional fields) to Gemini and returns a 2–3 sentence draft for the seller to edit.

---

## Known limitations

- Online payment, delivery tracking, wishlist, ratings and reviews, recommendations, notifications, dark mode, complaint/report button, password reset and buyer-side order cancellation are out of scope.
- MongoDB Atlas is required (transactions need a replica set; a plain local MongoDB server will not work).
- Images are stored on the local disk in `public/uploads/`. Free hosting services often lose disk files on restart; the project is intended to be demonstrated locally.
- The AI features depend on Gemini (free-tier limits, slow responses and outages cause the assistant to fall back to keyword search and the description generator to prompt the seller to write by hand).
- The cart is in the browser. It is not shared between browsers or devices.
- Logout is client-side only (the token stays valid until it expires; blocked and deleted accounts are refused at once because every request re-checks the database).
- Rate-limit counters reset on server restart and are not shared between multiple server instances.

---

## Demo flow

1. Signup and login as Ayesha Khan.
2. Open **Sell**, fill in a title, click **Generate description**, edit, publish.
3. Log out and log in as Bilal Ahmed. Use search, filters and sorting on **Products**.
4. Open the chat widget and send `calculator under 1500` — it shows the Casio Scientific Calculator.
5. Add a product to the cart, go to checkout, confirm the order.
6. Log in as Ayesha, open **Incoming Orders**, accept the order.
7. Log back in as Bilal — My Orders shows **Accepted** and the seller's phone.
8. Log in as the admin. Open **Admin Panel**: dashboard, users, products, orders, categories. Optionally: block a seller and observe the "Needs admin action" flag on their accepted order; resolve it.

---

## Future work

Real payment gateway · Ratings and reviews · Wishlist · Recommendations · Notifications · Dark mode · Report button · Buyer-side order cancellation · Password reset · Native mobile app · Cloud image storage for live deployment.
