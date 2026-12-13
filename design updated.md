# CampusKart: Design

## 1. Architecture

```
Browser (static HTML + Bootstrap 5 + vanilla JS)
   |  fetch() with  Authorization: Bearer <JWT>
   v
Express server (server.js)  --serves-->  public/ (pages, css, js, uploads)
   |-- middleware: helmet, cors, json (10kb limit), rate limits, auth, admin, upload, errorHandler
   |-- routes: auth, products, orders, categories, ai, admin
   |-- utils: gemini, escapeRegex, asyncHandler, validators, HttpError, transaction, files, blockedSellers
   v
MongoDB Atlas (Mongoose models, transactions)     Gemini API (backend only)
```

One Node server sends the web pages and answers API calls, so there are no CORS or hosting complications. The AI key never reaches the browser.

### Technology decisions

| Decision | Choice | Reason |
|---|---|---|
| Frontend | Plain HTML/CSS/JS + Bootstrap 5 | No build step; easy to explain in viva |
| Module system | CommonJS (`require`) | Beginner-friendly |
| Auth | JWT (7 days) in `localStorage` | Simpler than cookies plus CSRF; safe if all text is escaped (Req. 13.5) |
| Passwords | `bcryptjs` | Pure JS, installs everywhere |
| Database | MongoDB Atlas + Mongoose | Approved stack. Atlas clusters are replica sets, so transactions work |
| Multi-document changes | Mongoose transaction through one helper `utils/transaction.js` | All-or-nothing changes; one helper means beginners learn it once |
| AI SDK | `@google/genai` | Replaces deprecated `@google/generative-ai` |
| AI model | `GEMINI_MODEL` env variable | Model names change; no code edit needed |
| Validation | Mongoose validators + helpers in `utils/validators.js` | No extra library |
| Extra packages | `helmet`, `express-rate-limit` | Only two additions |
| Images | Multer to `public/uploads/` | Isolated in `middleware/upload.js` plus `utils/files.js`, so Cloudinary can replace it later |
| Cart | `localStorage`, one key per user id | Items are unique, no quantity, no server model needed |
| Tests | Manual (Postman and browser) | Automated tests not requested |
| Package versions | Fixed major versions (table below) | One Express major and a Mongoose major that supports `connection.transaction`; no surprises from `latest` |

Packages: `express mongoose dotenv cors bcryptjs jsonwebtoken multer helmet express-rate-limit @google/genai`, dev `nodemon`. CORS is configured for same-origin use only (the site and API share one server).

**Package major versions** (install with the major pinned, for example `npm install express@4`; npm then writes a `^` range of that major into `package.json`):

| Package | Major | Note |
|---|---|---|
| Node.js | 20.19 or newer | Mongoose 9.13 needs 20.19+, Multer 2 needs 10.16+ |
| `express` | 4 | Stays on 4 so `asyncHandler` and `req.query` behave as designed; Express 5 is not used |
| `mongoose` | 8 | Provides `connection.transaction()`; works with Atlas replica sets |
| `dotenv` | 16 | |
| `cors` | 2 | |
| `bcryptjs` | 2 | CommonJS `require` works (3.x is not used) |
| `jsonwebtoken` | 9 | |
| `multer` | 2 | |
| `helmet` | 8 | |
| `express-rate-limit` | 7 | Compatible with Express 4 |
| `@google/genai` | 1 | See risk table for CJS import |
| `nodemon` (dev) | 3 | |

## 2. Folder structure

**Repository root:** the local Windows folder `C:\Users\Lenovo\Downloads\CampusKart WF Project` is the repository root. The tree below is created directly inside it (there is no extra `campuskart/` subfolder), and `npm init`, `git init`, `.env` and `node_modules` all live in this root. The root already contains the three specification files, `spec-backup/` (copies of the originals), `CampusKart_Project_Guide.md` and `Project Idea Report`; these stay where they are and are never edited or moved by the application work.

```
CampusKart WF Project/   (repository root)
├── server.js
├── package.json
├── .env                 (never committed)
├── .env.example
├── .gitignore           (.env, node_modules, public/uploads/*, keeps uploads/.gitkeep; public/demo/ is tracked)
├── README.md
├── config/db.js
├── models/       User.js  Product.js  Order.js  Category.js
├── routes/       auth.js  products.js  orders.js  categories.js  ai.js  admin.js
├── middleware/   auth.js  admin.js  upload.js  rateLimit.js  errorHandler.js
├── utils/        gemini.js  escapeRegex.js  asyncHandler.js  validators.js
│                 HttpError.js  transaction.js  files.js  blockedSellers.js
├── scripts/      seed.js
├── docs/         VIVA_NOTES.md   (viva preparation notes; tracked in Git; written in task 11.3)
└── public/
    ├── css/style.css
    ├── img/placeholder.png
    ├── demo/                (tracked in Git: sample images used only by scripts/seed.js)
    ├── uploads/.gitkeep     (runtime uploads only; contents are not tracked)
    ├── js/       api.js  auth.js  ui.js  cart.js  layout.js  chatbot.js
    │             category-icons.js    ← shared icon engine (homepage + admin)
    │             + one file per page: home.js login.js signup.js products.js product.js
    │               cart-page.js checkout.js my-orders.js my-listings.js incoming-orders.js
    │               add-product.js profile.js
    ├── admin/
    │   ├── dashboard.html  users.html  products.html  orders.html  categories.html
    │   └── js/       admin-dashboard.js  admin-users.js  admin-products.js  admin-orders.js  admin-categories.js
    └── *.html    index login signup products product cart checkout
                  my-orders my-listings incoming-orders add-product profile 404
```

**Category icon engine (`public/js/category-icons.js`):** the single source of truth for icon assignment. Loaded on the homepage and the admin categories page. Exposes `window.CategoryIcons` with `resolve(name)`, `html(name, {size})`, `explain(name)`, `svg(key, {size})`, `label(key)` and `keys()`. Icons are derived from the category name at render time; nothing is stored in the database or hard-coded in HTML. The engine handles Unicode normalisation, plural reduction, 2 029 keyword terms across 142 icons, priority scoring, typo tolerance (Damerau–Levenshtein, 1 error) and partial/prefix matching. Unknown names produce the generic tag icon.

**Tests (`tests/category-icons.test.js`):** a plain Node script with 1,758 assertions covering 411 named cases, singular/plural pairs, case/spacing/punctuation invariance, hostile inputs, registry integrity, rule consistency and a performance check. Run with `npm test`. Exit code 0 = all pass. JavaScript syntax can be checked with `npm run check:js`.

**Admin script path (single rule):** the five admin page scripts live in `public/admin/js/` and are loaded by the admin pages as `/admin/js/admin-<page>.js` (for example `/admin/js/admin-users.js`). They use the shared scripts from `public/js/` (`/js/api.js`, `/js/auth.js`, `/js/ui.js`, `/js/layout.js`). No admin page script is placed in `public/js/`.

Routes contain the logic directly (no separate controllers) to keep the number of files small. Repeated logic lives in `utils/`.

## 3. Data models

All schemas use `timestamps: true` (`createdAt`, `updatedAt`).

**User**: `name` (req, max 60), `email` (req, unique, lowercase, trimmed), `password` (req, `select:false`, bcrypt hash), `phone` (req, 7-15 digits), `department` (req, max 60), `role` (`user`|`admin`, default `user`), `isBlocked` (default false).

**Category**: `name` (req, unique, trimmed, max 40). The 6 defaults (Books & Notes, Electronics, Stationery, Accessories, Sports, Other) exist as database documents created by `scripts/seed.js` (task 3.1), and the admin can add, rename and delete them afterwards. Category names are never hard-coded in the frontend: the home page tiles, the filters, the add/edit product form and the AI prompt all read the list from the database, the pages through `GET /api/categories`.

**Product**: `title` (**required**, max 100), `description` (optional, max 1000), `price` (**required**, number > 0), `category` (**required** String, name of a Category, validated in the route), `condition` (**required**, `New`|`Like New`|`Used`), `image` (optional path, default `/img/placeholder.png`), `seller` (**required**, ref User), `status` (`available`|`sold`, default `available`).
Indexes: text index on `title` + `description`; `{status, category, price}`; `{seller}`.

**Order**:

| Field | Type | Note |
|---|---|---|
| buyer | ObjectId (User) | |
| seller | ObjectId (User) | |
| product | ObjectId (Product) | |
| productTitle | String | snapshot |
| price | Number | snapshot, from the database at order time |
| buyerName | String | snapshot |
| sellerName | String | snapshot |
| status | String | `Pending` (default) / `Accepted` / `Rejected` / `Completed` |
| resolvedByAdmin | Boolean | default false; set true when an admin resolves a stuck order (5.13) |

Indexes: `{buyer}`, `{seller}`, `{product, status}`, and a **partial unique index** on `{buyer, product}` where `status = 'Pending'` (blocks duplicate pending orders even for simultaneous requests).

Why snapshots: if a product or user is deleted, order history still shows title, price and both names. Lists show the live name when the user still exists and fall back to the snapshot when the user is gone. The snapshot `price` is fixed when the order is created: editing a product's price later (5.5) never changes the price of existing orders, whatever their status.

## 4. API specification

### 4.1 Conventions

- Base path `/api`. Bodies are JSON unless noted (product create/edit use `multipart/form-data`).
- Auth header: `Authorization: Bearer <token>`.
- Access levels: **Public**, **User** (valid token, not blocked), **Owner** (User who owns the resource), **Seller** (User who is the order's seller), **Admin**.
- Admin boundary: an admin manages users, products, orders and categories (4.7), but cannot create product listings (`POST /products`) or place buyer orders (`POST /orders`). Both routes refuse an admin with 403 ("Admin accounts cannot create listings" / "Admin accounts cannot place orders") before any other work. Admins keep the other User routes (profile, AI description API, order lists, which are simply empty for them).
- Error body: `{ "message": "..." }`, plus `"errors": { "field": "message" }` for form validation (400).
- Status codes: 200 OK, 201 Created, 400 validation or invalid transition, 401 missing/invalid token or bad credentials, 403 blocked or not allowed, 404 not found (also for malformed ids), 409 conflict with current state, 429 rate limited, 502 AI service failure, 500 unexpected.
- Shared objects:
  - `User`: `{ _id, name, email, phone, department, role, createdAt }` (never includes password).
  - `ProductCard`: `{ _id, title, price, image, condition, category, status, createdAt }`.
  - `Product`: `ProductCard` + `description`, `seller: { _id, name, department }`.
  - `Paged<T>`: `{ items: T[], page, limit, total, totalPages }`.
- Paging params everywhere: `page` (default 1), `limit` (default 12, max 50). Invalid ids return 404.
- Numeric query values follow one rule everywhere (also 5.8). Non-string values (arrays, objects such as `q[$ne]=x`) are ignored as if absent. An empty string is treated as absent.
  - `page` and `limit` are never errors: a value that is not a whole number of at least 1 is replaced by its default, and `limit` above 50 is set to 50.
  - Filter numbers (`minPrice`, `maxPrice`) must be finite numbers of at least 0. Anything else (for example `abc`, `-5`, `Infinity`) returns 400 with `errors: { minPrice: "..." }` (or `maxPrice`). `minPrice > maxPrice` returns 400 with an `errors` entry on `maxPrice`.
- Rate limits (per IP): whole API 300 requests / 15 min; signup and login 10 / 15 min; `/ai/assistant` 20 / 10 min; `/ai/description` 10 / 10 min. These limits are fixed and are not lowered, raised, made configurable or switched off for testing.
- **Testing the rate limiters.** `express-rate-limit` keeps its counters in the memory of the running Node process (its default in-memory store), per IP. On a local machine Postman and the browser share one IP, so they share the counters. To reset them between tests, restart the dev server: type `rs` and press Enter in the terminal running `npm run dev` (nodemon), or stop it with `Ctrl+C` and start it again; nodemon also restarts on any saved code change. Restarting clears every limiter at once. Plan the tests so that the 429 check runs last in a session (for example the 11th login attempt), and restart before continuing with other tests or before a demo.

### 4.2 Auth

| Method | Route | Access | Request | Success response | Errors |
|---|---|---|---|---|---|
| POST | `/auth/signup` | Public | `{ name, email, password, phone, department }` | 201 `{ token, user }` | 400 validation (`errors`), 409 email already registered, 429 |
| POST | `/auth/login` | Public | `{ email, password }` | 200 `{ token, user }` | 400 missing fields, 401 "Invalid email or password", 403 account blocked (only after correct password), 429 |
| GET | `/auth/me` | User | none | 200 `{ user }` | 401, 403 |
| PUT | `/auth/me` | User | `{ name?, phone?, department? }` (other fields ignored) | 200 `{ user }` | 400, 401, 403 |

### 4.3 Categories

| Method | Route | Access | Request | Success response | Errors |
|---|---|---|---|---|---|
| GET | `/categories` | Public | none | 200 `{ items: [{ _id, name }] }` sorted by name | none |
| GET | `/admin/categories` | Admin | none | 200 `{ items: [{ _id, name, productCount }] }` | 401, 403 |
| POST | `/admin/categories` | Admin | `{ name }` | 201 `{ category }` | 400 empty/too long, 409 duplicate |
| PUT | `/admin/categories/:id` | Admin | `{ name }` | 200 `{ category }` | 400, 404, 409 duplicate or category in use |
| DELETE | `/admin/categories/:id` | Admin | none | 200 `{ message }` | 404, 409 category in use |

### 4.4 Products (`/products/mine` is registered BEFORE `/products/:id`)

| Method | Route | Access | Request | Success response | Errors |
|---|---|---|---|---|---|
| GET | `/products` | Public | query: `q`, `category`, `condition`, `minPrice`, `maxPrice`, `sort` = `latest` (default) / `price_asc` / `price_desc`, `page`, `limit` | 200 `Paged<ProductCard & { seller: { name } }>` (only `available`, sellers not blocked) | 400 invalid `minPrice` or `maxPrice`, or minPrice > maxPrice (see 4.1) |
| GET | `/products/mine` | User | query: `status?` (`available`/`sold`), `page`, `limit` | 200 `Paged<ProductCard & { description }>` (any status) | 401, 403 |
| GET | `/products/:id` | Public | none | 200 `{ product }` (available or sold; seller limited to `_id, name, department`) | 404 unknown, malformed, or seller is blocked (same for every viewer; admins use the admin products list) |
| POST | `/products` | User | form-data: `title, description?, price, category, condition, image?` (file field `image`) | 201 `{ product }` | 400 validation or bad file, 401, 403 blocked or the caller is an admin (4.1). An uploaded file is deleted on every failure |
| PUT | `/products/:id` | Owner only (admin is refused) | form-data, any of the create fields; new `image` replaces the old file | 200 `{ product }` | 400, 403 not owner, 404, 409 product is sold |
| DELETE | `/products/:id` | Owner or Admin | none | 200 `{ message }` | 403, 404, 409 only when the owner deletes a product that has an Accepted order. An admin may delete it for moderation. Orders are never deleted |
| PUT | `/products/:id/sold` | Owner | none | 200 `{ product }` | 404 id malformed or product does not exist; 403 caller is not the owner (admins included); 409 product is already `sold` (or became sold during the request) |

Deleting a product or marking it sold also rejects its Pending orders, in one transaction (see 5.5). Image files are deleted only after that transaction commits.

### 4.5 Orders

| Method | Route | Access | Request | Success response | Errors |
|---|---|---|---|---|---|
| POST | `/orders` | User (not admin) | `{ productIds: [id, ...] }` (1-20 unique ids) | 201 `{ created, results: [{ productId, ok, orderId?, message? }] }` when at least one order was created; 400 with the same body when none was created | 400 invalid body (not an array, 0 or more than 20 entries, a non-string entry, or **duplicate ids**: `{ message: "Duplicate product ids are not allowed", errors: { productIds: "..." } }`, no `results`, nothing processed), 401, 403 blocked or admin |
| GET | `/orders/mine` | User | query: `status?`, `page`, `limit` | 200 `Paged<BuyerOrder>` | 401, 403 |
| GET | `/orders/incoming` | User | query: `status?`, `page`, `limit` | 200 `Paged<SellerOrder>` | 401, 403 |
| PUT | `/orders/:id/status` | Seller of that order | `{ status: "Accepted" \| "Rejected" \| "Completed" }` | 200 `{ order }` | 400 invalid status or transition, 404 not found or not your order, 409 product already sold, or (when accepting) the buyer is blocked |

Order shapes:
- `BuyerOrder`: `{ _id, status, price, productTitle, createdAt, resolvedByAdmin, product: { _id, image, status } | null, seller: { name, department, phone? } }`. `seller.name` is the live name, or `sellerName` if the user is gone. `phone` is present only when status is `Accepted` or `Completed`. `resolvedByAdmin` is a boolean (true when an admin resolved the order, 5.13); the UI shows the "Resolved by admin" label when it is true.
- `SellerOrder`: same (including `resolvedByAdmin`), with `buyer: { name, department, phone? }` instead of `seller`.
- A `product: null` means the product was deleted; the UI then shows the snapshot title and a generic image.

### 4.6 AI

| Method | Route | Access | Request | Success response | Errors |
|---|---|---|---|---|---|
| POST | `/ai/description` | User | `{ title (req, <=100), category?, condition?, price? }` | 200 `{ description }` | 400, 401, 429, 502 "AI is unavailable, please write it yourself" |
| POST | `/ai/assistant` | Public | `{ message (req, <=300) }` | 200 `{ reply, interpreted: { category, keyword, maxPrice } \| null, products: ProductCard[] (max 8), usedFallback }` | 400 empty/too long, 429 |

`/ai/assistant` never returns products of blocked sellers. It returns 200 with `products: []` and a polite `reply` when nothing matches or Gemini fails; it does not return 502.

### 4.7 Admin (all routes need Admin; non-admin gets 403)

| Method | Route | Request | Success response | Errors |
|---|---|---|---|---|
| GET | `/admin/stats` | none | 200 `{ users, categories, products: { total, available, sold }, orders: { total, Pending, Accepted, Rejected, Completed } }` | |
| GET | `/admin/users` | query: `q?` (name or email, escaped), `page`, `limit` | 200 `Paged<{ _id, name, email, phone, department, role, isBlocked, createdAt }>` | |
| PUT | `/admin/users/:id/block` | `{ blocked: true \| false }`. Changes only `isBlocked`; products and orders are untouched | 200 `{ user }` | 400 not a boolean or target is yourself, 403 target is an admin, 404 |
| DELETE | `/admin/users/:id` | none | 200 `{ message }` | 400 yourself, 403 target is an admin, 404, 409 user has an Accepted, not completed order |
| GET | `/admin/products` | query: `status?`, `q?`, `page`, `limit` | 200 `Paged<ProductCard & { seller: { _id, name, email, isBlocked } }>`. Includes products of blocked sellers | |
| GET | `/admin/orders` | query: `status?`, `needsAction?` (`true`), `page`, `limit` | 200 `Paged<{ _id, status, price, productTitle, buyerName, sellerName, createdAt, resolvedByAdmin, needsAction, buyer?, seller? }>`. `needsAction` is true for Accepted orders whose seller is blocked. No phone numbers | |
| PUT | `/admin/orders/:id/resolve` | `{ status: "Completed" \| "Rejected" }` | 200 `{ order }` | 400 invalid status, 404, 409 order is not Accepted or its seller is not blocked |
| (categories) | see 4.3 | | | |

Admin deletes a product with the same `DELETE /products/:id` route (Admin allowed). There is no admin edit route for products.

## 5. Key flows

### 5.1 Authentication middleware (`middleware/auth.js`)
1. Read `Authorization: Bearer <token>`; verify with `JWT_SECRET`. Failure gives 401.
2. Load the user by id from MongoDB. If missing, 401. If `isBlocked`, 403.
3. Attach `req.user`. `middleware/admin.js` then checks `req.user.role === 'admin'` (else 403).

The user is loaded from the database on every request, so blocking takes effect immediately even for old tokens. The server refuses to start if `MONGO_URI` or `JWT_SECRET` is missing.

### 5.2 Cart separation between accounts (`public/js/cart.js`)
- After login, the browser stores `campuskart_token` and `campuskart_user` (`{ id, name, role }`).
- The cart key is built from the current user: `campuskart_cart_<userId>`. If there is no logged-in user, `getCart()` returns `[]` and `addToCart()` redirects to `login.html?next=<current page>`.
- `getCart()` parses the stored JSON in `try/catch`, keeps only unique 24-character hex strings, and returns at most 20 ids. Anything else is discarded.
- Logout removes `campuskart_token` and `campuskart_user` only. The cart stays under the user's own key, so it is back when that same user logs in again, and a different account on the same browser reads a different key and never sees it.
- Checkout removes only successfully ordered ids from that user's key.
- The navbar badge reads `getCart().length` for the current user and refreshes on the `storage` event (other tabs).
- The cart holds only product ids (no prices), so a manipulated `localStorage` cannot change what the server charges.
- Admins have no cart: `addToCart()` refuses when the stored role is `admin` (admins cannot place orders, 4.1), and the product page hides Add to Cart for admins.

### 5.3 Placing orders
Before anything is processed: an admin caller gets 403 (4.1). The body is validated as a whole: `productIds` must be an array of 1-20 strings with no duplicates. Duplicates are not silently merged; the request fails with 400 and an `errors.productIds` message (see 4.5), and no order is created. A string that is not a valid ObjectId does not fail the whole request; it becomes a failed item ("Product not found") in the results.

For each product id (max 20):
1. Load the product with its seller. Reject the item if missing, `sold`, `seller == buyer`, or the seller is blocked ("This seller is currently unavailable").
2. Create the order with `price`, `seller`, `productTitle`, `sellerName` from the product and seller, and `buyerName` from `req.user`.
3. If MongoDB reports a duplicate-key error (the partial unique index), report "You already have a pending order for this item".
Return the per-item result list. This flow creates single documents, so it needs no transaction.

### 5.4 Accepting an order (transaction)
All changes happen inside one transaction, so either all of them are saved or none. Step (0) is only a read check; steps (a), (b) and (c) are the three writes.

```js
// routes/orders.js (simplified)
const order = await Order.findOne({ _id: id, seller: req.user._id });   // 404 if null
if (order.status !== 'Pending') throw new HttpError(400, 'Order is not pending');

try {
  await runInTransaction(async (session) => {
    // (0) a blocked buyer cannot be accepted (the seller may still reject the order)
    const buyer = await User.findById(order.buyer).session(session);
    if (!buyer || buyer.isBlocked) throw new HttpError(409, 'The buyer is blocked');

    // (a) claim the order
    const claimed = await Order.findOneAndUpdate(
      { _id: order._id, seller: req.user._id, status: 'Pending' },
      { status: 'Accepted' }, { new: true, session });
    if (!claimed) throw new HttpError(400, 'Order is not pending');

    // (b) claim the product only if it is still available
    const product = await Product.findOneAndUpdate(
      { _id: order.product, status: 'available' },
      { status: 'sold' }, { session });
    if (!product) throw new HttpError(409, 'This item has already been sold', 'ALREADY_SOLD');

    // (c) reject all other pending orders for this product
    await Order.updateMany(
      { product: order.product, _id: { $ne: order._id }, status: 'Pending' },
      { status: 'Rejected' }, { session });
  });
} catch (err) {
  if (err.status === 409 && err.code === 'ALREADY_SOLD') {
    // the transaction was rolled back; clean up the stale order (not done for 'buyer is blocked')
    await Order.updateOne({ _id: order._id, status: 'Pending' }, { status: 'Rejected' });
  }
  throw err;
}
```

Why it is safe (simple language):
- A transaction is all-or-nothing. If any step throws, MongoDB undoes every change made inside it.
- Step (b) only matches while the product is `available`. Two requests that try to accept at the same moment conflict on the same product document. MongoDB makes one of them wait or retry; the retry finds the product already `sold`, gets `null`, and fails with 409. Only one order can end up `Accepted`.
- `runInTransaction` wraps `mongoose.connection.transaction(...)`, which retries automatically on temporary write conflicts. The callback is written so repeating it is harmless.
- Reject and Complete are single updates with the required current status in the filter (`Pending` for Reject, `Accepted` for Complete). They need no transaction. Transitions not in the allowed list return 400.

An order placed in the short moment after a product sells stays `Pending`, but can never be accepted. If the seller tries, they get 409 and the order becomes `Rejected`.

### 5.5 Mark sold and product delete (transactions)
- **Mark sold:** the checks run in this fixed order, each with its own status code:
  1. Malformed id, or no product with that id: **404**.
  2. `product.seller` is not `req.user._id` (an admin is never the owner): **403**.
  3. `product.status` is already `sold`: **409** "Product is already sold".
  4. Otherwise, in a transaction: `Product.findOneAndUpdate({ _id, seller: me, status: 'available' }, { status: 'sold' })`; if `null` (the product was sold by a concurrent request after step 3), **409** and nothing is saved; then `Order.updateMany({ product, status: 'Pending' }, { status: 'Rejected' })`.
- **Delete product:** load the product (404). If `req.user` is neither owner nor admin, 403. If the requester is the owner and an `Accepted` order exists for it, 409. Otherwise:
  ```js
  let imagePaths = [];
  await runInTransaction(async (session) => {
    imagePaths = [];                                   // reset: the callback can be retried
    await Order.updateMany({ product: id, status: 'Pending' }, { status: 'Rejected' }, { session });
    await Product.deleteOne({ _id: id }, { session }); // orders are NEVER deleted
    imagePaths = [product.image];                      // only collect; no file work here
  });
  await deleteImagesQuietly(imagePaths);               // runs only after a successful commit
  ```
  An admin may delete a product that has an `Accepted` order (moderation). That order keeps its snapshots (`productTitle`, `price`, `buyerName`, `sellerName`) and `status`, stays in both parties' order lists (`product: null`, generic image) and the seller can still mark it `Completed`, because completing only changes the order.
- **Edit product:** only `product.seller == req.user._id` (admin gets 403), and only while `status === 'available'`. Only whitelisted fields are copied from the request. Changing `price` affects only the product; existing orders keep their snapshot `price` (section 3). This is a single update (no transaction): save to the database first; after it succeeds, delete the old image if a new one was uploaded. If the update fails, delete the newly uploaded file and keep the old one.

### 5.6 AI description (`utils/gemini.js`)
- One shared client created from `GEMINI_API_KEY` and `GEMINI_MODEL`.
- Prompt: write a short, honest 2-3 sentence description for a university marketplace listing; no invented specs; no contact details. User inputs are length-limited and passed as data.
- 10 second timeout; errors map to a friendly 502.

### 5.7 AI assistant pipeline
```
message (<=300 chars)
  -> Gemini with JSON output; prompt includes category names loaded from DB and the rule
     "understand English and Roman Urdu; respond only with {category, keyword, maxPrice}"
  -> JSON.parse in try/catch
  -> validate: category in DB list else null; keyword string <=50 else null; maxPrice number>0 else null
  -> build query ourselves: status:'available', seller not in blocked sellers, category?, price<=maxPrice?,
     keyword regex (escaped) on title/description
  -> if results: return them
  -> else fallback: escaped regex on original message words (status:'available', seller not blocked), usedFallback = true
  -> return up to 8 products plus a short reply text
```
Gemini only converts text to three filter values. It never sees or returns database data. If Gemini is down, the fallback runs, so the demo never breaks.

### 5.8 Search query building (`GET /api/products`)
Every query value must be a string (non-strings are ignored); numbers follow the single rule in 4.1 (`page` and `limit` fall back to defaults and `limit` is capped at 50; an invalid `minPrice` or `maxPrice`, or `minPrice > maxPrice`, returns 400 with an `errors` entry); `q` goes through `escapeRegex` and is matched with a case-insensitive regex on title and description. Sorting uses a whitelist map, never raw user input. The text index is kept for future use. Products of blocked sellers are excluded with `seller: { $nin: blockedIds }` (see 5.12).

### 5.9 Uploads
`multer.diskStorage` with random file names (`crypto.randomBytes`), `limits.fileSize = 2MB`, `fileFilter` checking mimetype and extension. `errorHandler` converts Multer errors into 400 messages. Uploaded files are served as static images only.

**Runtime uploads and demo images are separate directories.** `public/uploads/` holds only files uploaded by users while the app runs; it is git-ignored (except `.gitkeep`). `public/demo/` holds the sample images used by `scripts/seed.js`; it is tracked in Git, so a clean clone plus seed shows the demo products with images. Seeded products store paths like `/demo/<name>.jpg` in `Product.image`. Because those paths do not match the `deleteImage` pattern above, deleting a seeded product never removes a demo file.

**File deletion rules (`utils/files.js`):**
- Database work and file deletion are kept apart: transactions change the database only. Files are deleted after the database change has succeeded, never inside a transaction callback (the callback may be retried or rolled back).
- `deleteImage(path)` accepts only paths that match `/uploads/<random-name>.(jpg|png|webp)`, where `<random-name>` is the 32 lowercase hex characters produced by `crypto.randomBytes(16).toString('hex')` (regex `^/uploads/[a-f0-9]{32}\.(jpg|png|webp)$`). Anything else (the placeholder, the tracked demo images in `/demo/`, `../` tricks, other folders) is ignored. A missing file is not an error.
- `deleteImagesQuietly(paths)` calls `deleteImage` for each path inside `try/catch`. It never throws, because after a successful commit the request must still succeed. A failed deletion is logged by file name only, and the leftover file is harmless.
- Multer saves the uploaded file before validation runs, so on every failure path in create and edit the new file is deleted. In these cases no database record refers to it.
- If a transaction fails, no existing image is deleted.

### 5.10 Deleting a user (admin)
1. 404 if missing. 400 if the target is yourself. 403 if the target is an admin.
2. Inside one transaction: if any order with `status: 'Accepted'` exists where the user is buyer or seller, throw 409 "User has an accepted order that is not completed". Otherwise, still inside the transaction, read the user's product image paths into a local array (reset at the start of the callback because it can be retried), then `Product.deleteMany({ seller })`, `Order.updateMany({ $or: [{buyer}, {seller}], status: 'Pending' }, { status: 'Rejected' })`, then `User.deleteOne`. The callback does database work only and never deletes a file.
3. Only after the transaction has committed successfully, call `deleteImagesQuietly(paths)`. If the transaction fails (including the 409), no file is deleted.
4. Orders are never deleted. Completed and rejected orders stay, and their lists use the `buyerName`/`sellerName` snapshots when the user is missing.

Blocking (`PUT /admin/users/:id/block`) is always allowed for non-admin users, even with Accepted orders. If the blocked user is a seller with Accepted orders, those become stuck orders, which an admin resolves (5.13) before the user can be deleted.

### 5.11 Phone number privacy
Orders are always loaded without phone numbers, then the route adds `phone` to the counterpart only for `Accepted` or `Completed` orders (buyer sees seller's phone, seller sees buyer's phone). The product detail page and admin order list never include phone numbers.

### 5.12 Hiding blocked sellers' listings (`utils/blockedSellers.js`)
- `getBlockedSellerIds()` runs `User.find({ isBlocked: true }).distinct('_id')`. There are only a few blocked users, so this is cheap and always up to date.
- Where it is used: `GET /products` (`seller: { $nin: ids }`), `GET /products/:id` (404 if the product's seller is in the list), both assistant queries (5.7), and `POST /orders` (the seller's `isBlocked` is checked in 5.3).
- The cart page needs nothing special. It loads each product through `GET /products/:id`, a 404 is shown as "no longer available", and the item cannot be ordered.
- Blocking and unblocking change only `User.isBlocked`. No product or order is modified, so unblocking makes the seller's still-`available` products visible again automatically, and order history is untouched.
- Admin routes (`/admin/products`, `/admin/orders`) do not apply the filter and show a "Seller blocked" indicator.
- `Pending` orders of a blocked seller are left as they are. They cannot be accepted while the seller cannot log in, and they continue when the seller is unblocked. Deleting the seller rejects them (5.10).

### 5.13 Resolving stuck orders (admin)
**Problem:** a blocked seller cannot log in, so an `Accepted` order of theirs can never be completed by them. It would also stop the admin from deleting the user (5.10).

**Process:**
1. The admin opens `admin/orders.html`. Orders that are `Accepted` with a blocked seller carry a "Needs admin action" badge and can be listed with `needsAction=true`.
2. The admin clicks Resolve and chooses `Completed` or `Rejected` (with a confirm dialog), which calls `PUT /admin/orders/:id/resolve`.
3. The route runs one transaction:
   ```js
   await runInTransaction(async (session) => {
     const order = await Order.findOne({ _id: id, status: 'Accepted' }).session(session);
     const seller = order && await User.findById(order.seller).session(session);
     if (!order || !seller || !seller.isBlocked) throw new HttpError(409, 'Order is not a stuck order');

     await Order.updateOne({ _id: id },
       { status, resolvedByAdmin: true }, { session });          // snapshots are never touched
     if (status === 'Rejected') {
       await Product.updateOne({ _id: order.product, status: 'sold' },
         { status: 'available' }, { session });                  // no-op if the product was deleted
     }
   });
   ```
4. Results:
   - `Completed`: the product stays `sold`.
   - `Rejected`: the product returns to `available`, but it stays hidden while its seller is blocked (5.12) and shows again if the seller is unblocked.
   - In both cases the order keeps all snapshots and stays in the buyer's and seller's history, with `resolvedByAdmin: true` shown as "Resolved by admin".
5. After all stuck orders are resolved, the admin can delete the user (5.10) if needed.

This is the only way an order moves out of `Accepted` without the seller. It does not add a general admin edit of orders, and it follows the existing statuses (no new status values).

## 6. Frontend design

### 6.1 Shared scripts
- `api.js`: `api(path, options)` wrapper that adds the token and parses JSON. On any non-2xx response it throws an `ApiError` with `message` (the server's readable message), `status`, and `data` (the **full parsed response body**, so `errors`, `results` and similar fields are never lost). The server's error body format is not changed. Rules:
  - **Checkout and other 400/404/409 responses:** thrown with `data` intact and no redirect. Example: when `POST /orders` creates nothing it returns 400 with the same `{ created, results }` body, and `checkout.js` reads `err.data.results` to show each item's reason.
  - **Login and signup (`/auth/login`, `/auth/signup`) are exempt from session handling.** A 401 (wrong password) or 403 (blocked account) from these two paths is just thrown; the form shows the message in place, with no redirect and no page reload (the form handler calls `preventDefault()`).
  - **401 on any other path** (missing, expired or invalid token, or the user no longer exists): clear `campuskart_token` and `campuskart_user` (never the cart) and redirect to `login.html?next=<current page>`. No redirect when already on `login.html`.
  - **403 on any other path:** the wrapper makes one direct `fetch` to `GET /auth/me` with the same token (not through `api()`, so it cannot loop). `/auth/me` returns 403 only for a blocked account. If it returns 403, the user was blocked while logged in: clear the session as above and redirect to `login.html?blocked=1`, where the login page shows "Your account has been blocked." If it returns 200 the original 403 was an ordinary permission error and is thrown unchanged. If it returns 401, treat it as the 401 case.
- `auth.js`: `getUser()`, `setSession()`, `requireLogin()` (any logged-in user), `requireUser()` (logged in and not an admin; an admin is sent to the home page), `requireAdmin()`, `logout()`.
- `ui.js`: `escapeHtml`, `toast`, `showLoading`, `showEmpty`, `productCardHtml`, `formatPrice` ("Rs. 1,500"), date formatter, confirm dialog helper.
- `cart.js`: per-account cart (see 5.2): `getCart`, `addToCart`, `removeFromCart`, `removeMany`, `cartCount`.
- `layout.js`: injects the navbar, footer and chatbot widget into every page based on login state and role, so navigation is written once. `layout.js` never references `chatbot.js` directly. It adds the widget by appending a `<script src="/js/chatbot.js">` element at runtime, and only starts it if `chatbot.js` registered itself (for example `window.CampusKartChatbot.init()` exists). If the file is missing (before Phase 9), fails to load, or does not register, `layout.js` silently skips the widget: no console error is thrown, and the navbar and footer are unaffected.
- `chatbot.js`: floating button, chat panel, message list, sends to `/api/ai/assistant`, renders result cards.

### 6.2 Look and feel
- Bootstrap 5 via CDN plus `style.css` with CSS variables: primary indigo/teal accent, light neutral background, rounded cards, soft shadows, consistent spacing.
- Product card: 4:3 image (object-fit cover), title (2-line clamp), price in bold, condition badge, category label.
- Grid: 1 column on phones, 2 on tablets, 3-4 on desktop. Filters collapse into an offcanvas panel on mobile.
- Status badges colored by state (Pending amber, Accepted blue, Rejected red, Completed green, Sold grey).
- Loading spinners, empty states, toasts, form validation feedback, confirm dialogs for destructive actions.
- Chat widget: fixed bottom-right button, panel full-width on small screens.

### 6.3 Page-to-API mapping

Guards: **Public** page, **Login** = `requireLogin()` redirect to `login.html?next=...` (any logged-in account), **User** = `requireUser()` (logged in, and an admin is sent to home because admins cannot sell or order), **Admin** = `requireAdmin()` (non-admin sent to home).

| Page | Guard | API calls | Main behavior |
|---|---|---|---|
| `index.html` | Public | `GET /categories`, `GET /products?sort=latest&limit=8` | Hero search, category tiles, latest products |
| `login.html` | Public | `POST /auth/login` | Store session, redirect to `next` or home. A wrong password shows the error in place (no redirect or reload); `?blocked=1` shows "Your account has been blocked." |
| `signup.html` | Public | `POST /auth/signup` | Create account, store session |
| `products.html` | Public | `GET /categories`, `GET /products` (filters, sort, page) | Filter form, results grid, pagination, empty state |
| `product.html?id=` | Public (Add to Cart needs login) | `GET /products/:id` | Detail, seller name/department, Add to Cart (per-account cart; hidden for the owner and for admins), Edit for owner only, sold badge |
| `cart.html` | User | `GET /products/:id` per cart item (max 20, in parallel) | Show items, flag unavailable, remove, total, go to checkout |
| `checkout.html` | User (empty cart redirects to cart) | `GET /products/:id` per item, `POST /orders` | Pay-at-pickup notice, confirm, per-item result list (read from `err.data.results` when the API answers 400 because nothing was created), clear only the successfully ordered items from cart |
| `my-orders.html` | User | `GET /orders/mine` | Orders, status badges, seller phone when Accepted/Completed, snapshot title and generic image if the product was deleted, "Resolved by admin" label (when `resolvedByAdmin` is true) |
| `my-listings.html` | User | `GET /products/mine`, `PUT /products/:id/sold`, `DELETE /products/:id` | Listings, edit link, mark sold, delete with confirm |
| `incoming-orders.html` | User | `GET /orders/incoming`, `PUT /orders/:id/status` | Accept / Reject / Complete buttons, buyer phone when Accepted/Completed, shows the 409 message when the buyer is blocked, works for orders whose product was deleted, "Resolved by admin" label when `resolvedByAdmin` is true |
| `add-product.html` (`?id=` for edit) | User | `GET /categories`, `POST /products`, `GET /products/:id` + `PUT /products/:id` (edit), `POST /ai/description` | Form, image preview, Generate description button |
| `profile.html` | Login | `GET /auth/me`, `PUT /auth/me` | View and edit name, phone, department |
| `404.html` | Public | none | Friendly not-found page with home link |
| `admin/dashboard.html` | Admin | `GET /admin/stats` | Counts cards |
| `admin/users.html` | Admin | `GET /admin/users`, `PUT /admin/users/:id/block`, `DELETE /admin/users/:id` | Search, paginate, block/unblock, delete with confirm and 409 message |
| `admin/products.html` | Admin | `GET /admin/products`, `DELETE /products/:id` | Status filter, "Seller blocked" badge, delete with confirm (works even with an Accepted order); no Edit button |
| `admin/orders.html` | Admin | `GET /admin/orders`, `PUT /admin/orders/:id/resolve` | Status and "needs admin action" filters, badge, Resolve button (Completed or Rejected, with confirm) only for stuck orders, "Resolved by admin" label |
| `admin/categories.html` | Admin | `GET /admin/categories`, `POST`, `PUT`, `DELETE /admin/categories/:id` | Add, rename, delete; shows product count and in-use message |
| Chat widget (every page) | Public | `POST /ai/assistant` | Messages, product cards, fallback and empty replies |

Notes: (1) Pages that need categories (`index.html`, `products.html`, `add-product.html`) always load them from `GET /categories`; no category name is written in any HTML or JS file (section 3). (2) Admin pages are in `public/admin/` and load their own script from `/admin/js/admin-<page>.js` plus the shared scripts from `/js/` (section 2).

### 6.4 Navigation by state
Visitor: Home, Products, Login, Signup. User: Home, Products, Sell (add-product), My Listings, Incoming Orders, My Orders, Cart (badge), Profile, Logout. Admin: the same public links (Home, Products) plus Admin Panel (dashboard, users, products, orders, categories), Profile, Logout. The admin navbar has no Sell, My Listings, Incoming Orders, My Orders or Cart, because admins cannot create listings or place orders (4.1).

## 7. Security summary

bcrypt hashing; JWT with expiry and DB re-check; role middleware; owner checks on every product/order mutation (admin cannot edit listings); server-side type checks (strings only), whitelists and length limits; 10kb JSON limit; escaped regex; Helmet; rate limits; upload restrictions; output escaping in the frontend; generic login errors; phone number privacy; per-account cart keys; transactions for multi-step database changes, with files deleted only after commit through a path-checking helper; hiding of blocked sellers' listings; secrets only in `.env` with startup checks; no stack traces in responses; `app.set('trust proxy', 1)` only if deployed behind a proxy.

Helmet's default Content-Security-Policy blocks CDN scripts and inline handlers. The server sets a CSP that allows the Bootstrap CDN and `'self'`, and page scripts are external files (no inline `onclick`).

## 8. Environment variables

```
PORT=5000
MONGO_URI=
JWT_SECRET=
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=
GEMINI_MODEL=
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

### npm scripts (defined in `package.json`)

| Command | Runs | Purpose |
|---|---|---|
| `npm start` | `node server.js` | Run the server |
| `npm run dev` | `nodemon server.js` | Run with auto-restart |
| `npm run seed` | `node scripts/seed.js` | Idempotent seed: admin account, the 6 categories, demo users and 15-20 demo products (safe to run repeatedly) |

## 9. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Transactions need a replica set | Atlas (approved) provides one; a plain local MongoDB would fail, so the README says to use Atlas. Task 1.4 verifies this early |
| Gemini free-tier limits or outage during demo | Fallback search, rate limit, test prompts beforehand |
| Atlas cluster idle or IP blocked | Check cluster and Network Access before the demo |
| Empty chatbot results | Seed 15-20 products with realistic names and prices |
| Free hosting loses uploaded files | Local demo by default; Cloudinary only if deploying |
| Blocking a seller leaves Accepted orders stuck | Allowed on purpose (urgent moderation); admin resolves them (5.13); Pending orders wait until unblock or deletion |
| A failed transaction or request leaves an orphan or missing image | Files deleted only after commit; the new upload is removed on failure; leftover files are harmless |
| `@google/genai` import style (CJS) | Confirm during task 8.1; fall back to dynamic `import()` if needed |
