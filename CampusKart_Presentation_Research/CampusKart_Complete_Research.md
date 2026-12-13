# CampusKart — Complete Project Research

## Presentation details

| Item | Information |
|---|---|
| Project | CampusKart |
| Subtitle | A Student Marketplace Web Application |
| Student | Saad Saleem |
| Registration No. | 004349/BSSE/F24 |
| Submitted to | Sir Sanaullah Shahbaz |
| Course | Webframeworks |
| Duration | 10–15 minutes |
| Purpose | University Classroom Project Presentation |
| Language | English |

## 1. Overview, problem, and objectives

CampusKart is a student-oriented web marketplace. A normal user account can both buy and sell. Sellers post individual items; buyers search, add product IDs to a browser-local cart, and submit pay-at-campus-pickup order requests. Sellers respond to incoming orders. Administrators oversee users, products, categories, statistics, and a special blocked-seller order case.

The project addresses the practical mismatch between students who need affordable class/hostel items and students who have usable goods to sell or reuse. Campus-oriented categories, listing condition, searchable descriptions, seller context, and a simple pickup request are the implemented response. The repository does not cite survey research or user metrics, so this is a project rationale rather than a quantified problem study.

Objectives:

1. Make student listings easy to create, search, filter, and inspect.
2. Support both buyer and seller tasks for one normal account.
3. Provide a clear order status flow without requiring online payment.
4. Give admins moderation and management tools.
5. Add optional AI assistance for listing copy and natural-language search.
6. Enforce validation, role checks, and ownership checks on the server.

The intended audience is students, but the app does not verify a campus email domain or student identity. No claim is made that the app is deployed for or used by a real campus population.

## 2. Roles and complete feature set

### Visitor

Can view the homepage, categories, search/browse available products, open product details, and use the public AI shopping assistant. Must authenticate for cart/order and seller activities.

### User (buyer and seller)

One `user` account can buy and sell. It can update name, phone, and department; create listings with title, description, price, category, condition, and optional image; edit available owned listings; mark owned items sold; delete owned listings; hold up to 20 product IDs in browser local storage; submit a pay-at-pickup order request; view buyer order history and seller incoming orders; and accept/reject/complete its own incoming orders.

### Admin

An `admin` can view dashboard counts, search/manage users, block/unblock/delete regular users, view/delete products, view all orders, resolve stuck accepted orders, and add/rename/delete categories. Admin routes are server-protected. Admins cannot buy, sell, create listings, edit product listings, or mark products sold. Self- and other-admin block/delete actions are restricted.

### Product discovery and categories

Public search uses case-insensitive title/description matching, category and condition, min/max price, sorting, and pagination. Default page size is 12 and maximum is 50. Public listing results show available products from non-blocked sellers. Product text is escaped for regex searching. A Product text index exists but is not used by the inspected regex listing route.

Categories are maintained in MongoDB and loaded dynamically by pages. Products store the category name as text, not a Category ObjectId. The frontend maps category names to outline SVG icons using `public/js/category-icons.js`; icons are not stored in the database. The test suite currently reports 142 icon/rule groups.

### Images

One optional JPG/JPEG, PNG, or WEBP file up to 2 MiB may be submitted per product. Multer uses a generated random filename and saves to local `public/uploads/`; Express static serving makes it available. Product data stores only a path. Missing images use a placeholder. Seed examples use tracked SVGs under `/demo/`. No cloud image store is implemented. Extension and MIME type agreement are checked; content scanning is not claimed.

### Cart and checkout

Cart holds product IDs only in browser local storage, per account, capped at 20. The cart and checkout pages reload product data and prices from the API. Checkout sends IDs only; the server supplies authoritative price, seller, and user data. It creates a separate Pending order per eligible product. Items can partially succeed/fail; successful IDs are removed from the browser cart. The UI describes cash on pickup. No payment is charged or processed online.

### Orders

Order statuses are Pending, Accepted, Rejected, and Completed. A buyer views their own orders; a seller views their own incoming orders. Seller transitions: Pending → Accepted or Rejected, then Accepted → Completed. Accepting atomically marks the item sold and rejects other pending requests for the product. A partial unique index blocks a buyer from creating duplicate pending orders for the same product. Phone numbers are returned to the counterpart only for Accepted or Completed order views.

Order records include snapshots of product title, price, buyer name, and seller name, preserving readable history if related records change or disappear. Orders are not deleted by product/user cleanup operations; relevant Pending records are rejected.

### Blocked users and admin resolution

Blocking a user takes effect on protected requests because middleware reloads current database state for every token. Blocked sellers' listings are excluded from public listing and AI search results; direct product detail behaves as not found. Blocking itself does not erase products/orders. An Accepted order whose seller becomes blocked is flagged for admin action. Admin can resolve it as Completed or Rejected. Rejecting makes a still-existing sold product available again, while its blocked seller continues to be excluded from public display.

### AI

- **Description generation:** authenticated endpoint; validates title and optional category/condition/price; Gemini is instructed to produce an honest 2–3 sentence draft from supplied details. The seller can edit it. AI failure produces a controlled unavailable response and manual writing remains possible.
- **Shopping assistant:** public floating widget, up to 300 characters per message; accepts English/Roman Urdu/mixed requests. Gemini extracts known category, keyword, and optional max price. Server validates the extracted values and queries real available product listings, excluding blocked sellers, returning at most eight cards. When needed it uses a keyword fallback. It is not a general chatbot or recommender.

### Not implemented

Online payments, shipping/delivery tracking, buyer order cancellation, wishlist, ratings/reviews, recommendations, notifications, messaging, complaint/reporting, password reset, institutional verification, MFA, and native mobile app are not implemented in the inspected source. No stock quantity beyond one item per Product exists.

## 3. Technology and architecture

Locked package versions: Express 4.22.3, Mongoose 9.13.4, bcryptjs 2.4.3, jsonwebtoken 9.0.3, Multer 2.5.0, Helmet 8.3.0, express-rate-limit 7.5.1, CORS 2.8.6, dotenv 16.6.1, `@google/genai` 1.52.0, and nodemon 3.1.11. HTML references Bootstrap 5.3.3. Frontend is plain HTML/CSS/JavaScript; there is no separate build system or SPA framework in package scripts.

```mermaid
flowchart LR
    Browser[Browser: HTML / CSS / JS] -->|static assets and same-origin JSON| Express[Node.js + Express]
    Browser -.-> Local[localStorage: session and cart IDs]
    Express --> Middleware[Helmet, CORS, rate limits, parsing]
    Middleware --> Routes[Auth, products, categories, orders, admin, AI]
    Routes --> Mongoose[Mongoose]
    Mongoose --> Mongo[(MongoDB replica set)]
    Routes --> Gemini[Google Gemini API]
    Routes --> Uploads[Local public/uploads directory]
    Browser -->|image GET| Express
```

Express serves the frontend and API on the same origin. `api.js` centralizes requests, JSON serialization, bearer-header injection, parsing, and error handling. `auth.js` stores the JWT and minimal identity in browser local storage. Protected middleware verifies JWT (HS256), reloads the user, then checks block/role and route-specific ownership. Gemini calls originate only in backend utility code. MongoDB access is through Mongoose. Product images are files on server disk, not binary data in MongoDB.

MongoDB transactions are required for acceptance, product/user deletion flows, and admin order resolution. Use a replica-set-capable MongoDB deployment. File cleanup occurs after transaction commit to prevent deletion of a file during a rolled-back database operation.

### API overview

| Method | Path | Access |
|---|---|---|
| GET | `/api/health` | Public |
| POST | `/api/auth/signup`, `/api/auth/login` | Public |
| GET, PUT | `/api/auth/me` | Authenticated account |
| GET | `/api/categories` | Public |
| GET | `/api/products`, `/api/products/:id` | Public |
| GET | `/api/products/mine` | Authenticated account |
| POST | `/api/products` | Authenticated non-admin |
| PUT | `/api/products/:id` | Owner, available product |
| PUT | `/api/products/:id/sold` | Owner, non-admin |
| DELETE | `/api/products/:id` | Owner or admin |
| POST | `/api/orders` | Authenticated non-admin |
| GET | `/api/orders/mine`, `/api/orders/incoming` | Authenticated account |
| PUT | `/api/orders/:id/status` | Seller of that order |
| POST | `/api/ai/description` | Authenticated account |
| POST | `/api/ai/assistant` | Public |
| GET | `/api/admin/stats`, `/api/admin/users`, `/api/admin/products`, `/api/admin/orders`, `/api/admin/categories` | Admin |
| PUT | `/api/admin/users/:id/block` | Admin |
| DELETE | `/api/admin/users/:id` | Admin |
| PUT | `/api/admin/orders/:id/resolve` | Admin |
| POST | `/api/admin/categories` | Admin |
| PUT, DELETE | `/api/admin/categories/:id` | Admin |

There is no cart endpoint; cart contents are browser-local IDs. See `09_Project_Facts_and_References.md` for the same inventory and source mapping.

## 4. Database design

### User

`name`, unique normalized `email`, hidden bcrypt `password`, `phone`, `department`, `role` (`user`/`admin`), `isBlocked`, timestamps.

### Product

`title`, optional `description`, positive `price`, category-name string, `condition`, image path, seller ObjectId reference to User, `status` (`available`/`sold`), timestamps. Indexes include text on title/description, status/category/price, and seller.

### Category

Unique `name`, timestamps. Product.category is not a reference; routes verify category existence.

### Order

ObjectId references to buyer User, seller User, and Product; snapshot `productTitle`, `price`, `buyerName`, `sellerName`; `status`; `resolvedByAdmin`; timestamps. Indexes include buyer, seller, product/status, and partial unique buyer/product for Pending orders.

```mermaid
erDiagram
    USER ||--o{ PRODUCT : sells
    USER ||--o{ ORDER : buys
    USER ||--o{ ORDER : sells_as
    PRODUCT ||--o{ ORDER : requested_as
    CATEGORY ||..o{ PRODUCT : "category name only"
```

Category's dotted relationship is a conceptual string association, not a MongoDB foreign key. Order snapshots preserve history. See `04_Database_Design.md` for field tables and full Mermaid diagram.

## 5. Security and validation

- Passwords are bcrypt-hashed (10 salt rounds); hidden by default in queries. Signup minimum length is eight.
- JWT default lifetime is seven days; HS256 verification; current user loaded from database on each protected request.
- Admin authorization and product/order ownership checks are server-side.
- Server validates request types, lengths, enum values, Mongo IDs, category existence, and numeric bounds; request role/seller/status fields are not trusted.
- Rate limits: global API 300/15 min; login/signup combined 10/15 min; AI description 10/10 min; assistant 20/10 min. Storage is in-process memory and resets on restart.
- Helmet CSP and security headers; CORS disallows cross-origin requests; API JSON body cap 10 KB.
- Image upload type extension/MIME agreement, one image max, 2 MiB cap, generated filename; narrowly allow-listed deletion paths.
- Public responses minimize personal fields; counterpart phone only on Accepted/Completed orders.
- Frontend uses `textContent` and escaped template output for dynamic values. Central API error handler avoids returning stack traces.

Not implemented: MFA, password reset, email verification, token revocation, shared rate-limit counters, or a claim of full security audit. Authentication stores bearer token in localStorage, not a secure cookie.

## 6. Testing and verification

Only tracked test file found: `tests/category-icons.test.js`. It exercises actual category icon mapping/normalization, hostile strings, generated SVG safety and registry/rule integrity, and runs a resolver loop. It is a plain Node script, not a browser or backend test framework.

Research verification runs: `npm test` → **1,758 checks passed, 0 failed**; `npm run check:js` → **52 JavaScript files, 0 syntax failures**. Both npm audits report zero vulnerabilities.

An isolated, uniquely named temporary MongoDB database passed ping, actual Mongoose schema, transaction rollback, successful transaction state, revision-write, temporary-record cleanup, and Express health/static startup checks with Mongoose 9.13.4.

No backend integration tests, DB workflow tests, browser automation, responsive viewport tests, or test reports were found. README contains a suggested demo path, but it is not evidence of a test being performed. A local health request timed out. No browser screenshots were captured, and the app was not started because startup could connect to the configured database.

## 7. UI/UX and demonstration

UI uses Bootstrap, a purple/indigo/lavender theme with teal accents, responsive CSS rules, product cards, consistent placeholders, status badges, loading/empty/error states with retry, dynamic category icons, accessible navigation/skip link, and an assistant panel. The homepage contains hero search, category tiles, latest products. Products page has filters/sort/pagination and narrow-screen offcanvas filters. Detail page has image, product facts and seller context. Buyer cart/checkout and buyer/seller order pages are separate. Admin has dashboard, users, products, orders, and categories pages.

Recommended 10–15 minute demo: homepage → browse/search/filter → product detail → seller form/AI draft → cart/checkout pay-at-pickup notice → seller incoming order accept/reject → buyer order history → admin overview. Use isolated demo data and avoid destructive operations on real data. This run did not capture screenshots; see `06_UI_UX_and_Demonstration.md` for a fuller screen list and recommended captures.

## 8. Limitations and future work

Current limitations: local disk images; memory-only rate counters; browser-local cart; MongoDB replica-set transaction requirement; partial rather than all-or-nothing multi-item checkout; category names are denormalized strings with a check/write race; no quantity inventory; optional provider-dependent AI; no online payments or delivery; and no broad automated test suite.

Proposed future work: durable cloud image storage and validation; shared rate limiter; integration and browser tests; robust category references/migration; checkout idempotency; secure password reset and verified institutional accounts if needed; optional notifications/messaging/reviews; and payment integration only with a separate security/transaction design. All these are proposals, not implemented features.

## 9. Presentation outline

Use `08_Presentation_Content.md` for the detailed 13-slide deck script and speaker notes. The outline includes: title, project idea, problem, objectives, roles, browse/list, cart/order, lifecycle, architecture, data model, AI/admin, security/testing, limitations/future scope. Estimated total is about 12 minutes 30 seconds.

## 10. Sources and accuracy notes

Source of truth is implementation under `server.js`, `routes/`, `models/`, `middleware/`, `utils/`, `public/`, `scripts/seed.js`, and `tests/`. Documentation consulted includes `README.md`, `CampusKart_Project_Guide.md`, `design updated.md`, `requirements updated.md`, and `tasks updated.md`; documentation claims were checked against relevant code.

No `.env` values or other credentials are reproduced. The seed script was not run; its demo users/products/categories are definitions, not verified live records. No database data was read. No application source or database records were modified.
