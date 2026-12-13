# CampusKart — Project Facts and References

## Presentation metadata

- Project: CampusKart
- Subtitle: A Student Marketplace Web Application
- Student: Saad Saleem
- Registration No.: 004349/BSSE/F24
- Submitted To: Sir Sanaullah Shahbaz
- Course: Webframeworks
- Duration: 10–15 minutes
- Purpose: University Classroom Project Presentation
- Language: English

## Verified technology versions

Versions from `package-lock.json` (lockfile version 3):

Project package name/version: `campuskart` 1.0.0.

| Package | Locked version | Purpose |
|---|---:|---|
| `express` | 4.22.3 | HTTP server and API routing |
| `mongoose` | 9.13.4 | MongoDB models and database access |
| `bcryptjs` | 2.4.3 | Password hashing |
| `jsonwebtoken` | 9.0.3 | Signed bearer tokens |
| `multer` | 2.5.0 | Multipart image upload |
| `helmet` | 8.3.0 | Security headers/CSP |
| `express-rate-limit` | 7.5.1 | Request rate limiting |
| `cors` | 2.8.6 | Cross-origin policy middleware |
| `dotenv` | 16.6.1 | Environment configuration loading |
| `@google/genai` | 1.52.0 | Gemini API client |
| `nodemon` | 3.1.11 | Development server restarts |
| Bootstrap | 5.3.3 | CSS framework via CDN references in HTML |

This workspace reported Node v24.21.0 and npm 11.19.0 during research; these are environment facts. `package.json` now declares Node >=20.19.0 to match Mongoose 9.13.4 compatibility.

## Core source paths

Use the repository-relative paths below to verify claims:

- App/bootstrap: `server.js`, `package.json`, `package-lock.json`, `.env.example`.
- Database connection: `config/db.js`.
- Models: `models/User.js`, `models/Product.js`, `models/Category.js`, `models/Order.js`.
- API routes: `routes/auth.js`, `routes/categories.js`, `routes/products.js`, `routes/orders.js`, `routes/admin.js`, `routes/ai.js`.
- Middleware: `middleware/auth.js`, `middleware/admin.js`, `middleware/upload.js`, `middleware/rateLimit.js`, `middleware/errorHandler.js`.
- Shared helpers: `utils/validators.js`, `utils/transaction.js`, `utils/gemini.js`, `utils/files.js`, `utils/blockedSellers.js`, `utils/escapeRegex.js`, `utils/HttpError.js`, `utils/asyncHandler.js`.
- Main pages: `public/index.html`, `public/products.html`, `public/product.html`, `public/add-product.html`, `public/cart.html`, `public/checkout.html`, `public/my-listings.html`, `public/my-orders.html`, `public/incoming-orders.html`, `public/profile.html`.
- Browser scripts: `public/js/api.js`, `auth.js`, `cart.js`, `home.js`, `products.js`, `product.js`, `add-product.js`, `cart-page.js`, `checkout.js`, `my-orders.js`, `incoming-orders.js`, `chatbot.js`, `layout.js`, `category-icons.js`.
- Admin pages/scripts: `public/admin/*.html`, `public/admin/js/*.js`.
- Theme: `public/css/style.css`.
- Seed definitions (not run): `scripts/seed.js`.
- Test: `tests/category-icons.test.js`.
- Project docs consulted: `README.md`, `CampusKart_Project_Guide.md`, `design updated.md`, `requirements updated.md`, `tasks updated.md`. Source implementation takes precedence.

## Model names and key constraints

- Models: `User`, `Product`, `Category`, `Order`; default collections: `users`, `products`, `categories`, `orders`.
- User roles: `user`, `admin`; `isBlocked` boolean.
- Product conditions: `New`, `Like New`, `Used`; statuses: `available`, `sold`.
- Order statuses: `Pending`, `Accepted`, `Rejected`, `Completed`; admin marker: `resolvedByAdmin`.
- Category stored in Product as a name string, not an ObjectId relation.
- Order stores references plus snapshots of product title/price and buyer/seller names.
- Product has no quantity field; one product document models a single item.
- User email and category name have unique schema indexes.
- Order has partial unique index on `{ buyer, product }` only for Pending.
- Product has text index on title/description, but public search code uses escaped regex queries.

## API endpoint inventory

All route paths use the `/api` prefix as mounted in `server.js`.

```text
GET    /api/health
POST   /api/auth/signup
POST   /api/auth/login
GET    /api/auth/me
PUT    /api/auth/me
GET    /api/categories
GET    /api/products
GET    /api/products/mine
GET    /api/products/:id
POST   /api/products
PUT    /api/products/:id
DELETE /api/products/:id
PUT    /api/products/:id/sold
POST   /api/orders
GET    /api/orders/mine
GET    /api/orders/incoming
PUT    /api/orders/:id/status
POST   /api/ai/description
POST   /api/ai/assistant
GET    /api/admin/stats
GET    /api/admin/users
PUT    /api/admin/users/:id/block
DELETE /api/admin/users/:id
GET    /api/admin/products
GET    /api/admin/orders
PUT    /api/admin/orders/:id/resolve
GET    /api/admin/categories
POST   /api/admin/categories
PUT    /api/admin/categories/:id
DELETE /api/admin/categories/:id
```

No cart API exists; cart contents are browser-local IDs. See `routes/*.js` for exact body/query schemas and role/ownership guards.

## Configuration names (names only; no values)

`server.js`, `.env.example`, and `scripts/seed.js` reference configuration keys including `PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. **No `.env` values, passwords, API keys, connection strings, or tokens are included in this package.**

## Seed data definitions versus live statistics

`scripts/seed.js` defines six initial category names, three demo user profiles, 18 demo product entries, and environment-configured admin setup. The seed script was not run. The report does not claim that those records currently exist in any database. No live database counts or real user statistics were queried.

## Test evidence

- Only test file found: `tests/category-icons.test.js`.
- Primary run command: `npm test`.
- Equivalent direct command: `node tests\category-icons.test.js`.
- JavaScript syntax command: `npm run check:js`.
- Actual latest run: `1758 checks passed, 0 failed`; category resolver reports 142 icons/rules and 2,029 terms.
- Full and runtime-only npm audits: both report zero vulnerabilities.
- An isolated temporary MongoDB database passed actual-model ping, rollback, success transaction, revision write, and cleanup checks with Mongoose 9.13.4.
- Express startup against that temporary database passed `/api/health` and static `index.html` checks.
- No tracked backend/API test suite or browser automation suite was found beyond the category-icon test.

## Screenshot and database verification

- Static responsive browser review was performed on `public/` at 1440 px, 768 px, 375 px, and 320 px; no horizontal overflow was detected.
- No genuine database-backed presentation screenshots were captured.
- An Express server was started only against a uniquely named isolated temporary MongoDB database and stopped after health/static checks.
- Temporary audit records and collections were cleared; no real user data or real application database collections were modified.
