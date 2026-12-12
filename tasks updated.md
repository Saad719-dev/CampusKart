# CampusKart: Implementation Plan

Rules for every task: small change, then verify before moving on. "Verify" uses Postman or the browser (no automated tests were requested). Requirement numbers are in brackets, for example [7.3] means Requirement 7, criterion 3. Stop at the end of each phase for a short review.

Verification placement: a check is run in the task where everything it needs already exists. A check that needs a later feature is marked *Deferred to task X* and is listed again in task X with its test-data prerequisites. No check is dropped, only moved. Rate-limit tests follow the reset procedure in design 4.1 ("Testing the rate limiters").

## Phase 0: Preparation (outside code)
- [ ] 0.1 Confirm the stack with the instructor; install Node.js LTS, Git, Postman; create a MongoDB Atlas cluster, database user and Network Access entry; get a Gemini API key; create the GitHub repo. *Verify:* `node -v` works; Atlas connection string ready.

## Phase 1: Project setup
- [ ] 1.1 Create the folder structure (design section 2) **directly inside the repository root `C:\Users\Lenovo\Downloads\CampusKart WF Project`** (no `campuskart/` subfolder; existing spec files, `spec-backup/`, the Guide and `Project Idea Report` are left untouched), `npm init` in that root, install packages with the major versions pinned as in the design 1 version table (Express 4, Mongoose 8, dotenv 16, cors 2, bcryptjs 2, jsonwebtoken 9, multer 2, helmet 8, express-rate-limit 7, `@google/genai` 1, dev `nodemon` 3; Node LTS 20 or newer), add npm scripts `start` (`node server.js`), `dev` (`nodemon server.js`) and `seed` (`node scripts/seed.js`, design 8), `.gitignore` (tracks `public/demo/`, ignores `public/uploads/*` except `.gitkeep`), `.env.example`, and an empty placeholder `docs/VIVA_NOTES.md` (filled in task 11.3). [13.2, 8.5] *Verify:* `npm run dev` starts without errors; `package.json` shows the expected majors and the three scripts; `git status` would not list `.env` or `node_modules`.
- [ ] 1.2 `config/db.js` and `server.js`: dotenv, startup check for `MONGO_URI` and `JWT_SECRET`, JSON parser with 10kb limit, static `public/`, Helmet with a CSP that allows the Bootstrap CDN, same-origin CORS, `/api/health`. [13.2, 13.3, 13.4] *Verify:* "Connected to MongoDB" appears; health returns OK; the server refuses to start with an empty `JWT_SECRET`.
- [ ] 1.3 `utils/HttpError.js` (status, message, optional `code`), `asyncHandler.js`, `escapeRegex.js`, `validators.js` (string check, ObjectId check, length helpers, paging helper that applies the `page`/`limit` default and cap rule, and a filter-number helper for `minPrice`/`maxPrice`, both per design 4.1), `blockedSellers.js` (`getBlockedSellerIds()`, design 5.12), `middleware/errorHandler.js` (JSON errors, `errors` map, Multer and Mongoose errors, hides stack), JSON 404 for unknown `/api` routes. [13.4, 13.6, 13.7, 3.5, 3.6] *Verify:* a bad route and a bad id both return `{message}` JSON.
- [ ] 1.4 `utils/transaction.js` (`runInTransaction` wrapping `mongoose.connection.transaction`, returns the callback's result). Rule for every caller: the callback contains database work only, is safe to run twice (it may be retried), and never deletes files; files are deleted after the helper returns. [7.3, 2.7, 11.3] *Verify* with a throwaway script: two writes inside the helper, then a thrown error; confirm both writes were rolled back in Atlas.
- [ ] 1.5 `middleware/rateLimit.js`: general API limiter, auth limiter, assistant limiter, description limiter (design 4.1). The limits stay exactly as specified; there is no test switch. Apply the general limiter in `server.js`. [13.3] *Verify:* `/api/health` still answers normally. The 429 behavior of each limiter is verified where its route exists: auth limiter in 2.3, description limiter in 8.2, assistant limiter in 9.1. Between those tests, reset the counters by restarting the dev server (design 4.1).

## Phase 2: Authentication
- [ ] 2.1 `models/User.js` with validation, unique lowercase email, `password select:false`. [1.3, 1.4]
- [ ] 2.2 `POST /api/auth/signup`: validation, bcrypt, role ignored, JWT, auth limiter. [1.1-1.4] *Verify:* signup succeeds; duplicate email, short password, non-string email and `role: admin` input all behave as specified.
- [ ] 2.3 `POST /api/auth/login`: generic error, password checked before blocked check, 7-day JWT. [1.5-1.7] *Verify:* token returned; wrong password gives the generic message; the 11th login attempt from the same IP within 15 minutes gives 429 (signup is limited the same way). Run the 429 check last, then restart the dev server (`rs` in nodemon, or stop and start it) to clear the in-memory counters before continuing; the 10 / 15 min limit itself is never changed. *Deferred to 7.2:* a blocked user's correct-password login returns 403 and a wrong password still returns the generic 401 (needs the admin block endpoint).
- [ ] 2.4 `middleware/auth.js` (token plus DB lookup plus blocked check) and `middleware/admin.js` (written now; no admin route exists until Phase 7). [1.7, 10.1, 13.1] *Verify (run after 2.5, using `GET /api/auth/me` as the protected route):* 401 without a token and with a malformed token; 401 for a token whose user was deleted from Atlas; 403 for a user whose `isBlocked` was set to `true` directly in Atlas (this tests the middleware only; the admin block endpoint is tested in 7.2). *Deferred to 7.1:* a non-admin gets 403 on an admin route.
- [ ] 2.5 `GET/PUT /api/auth/me` (whitelisted fields). [1.2, 1.8] *Verify:* update works; role and email in the body are ignored.
- [ ] 2.6 `scripts/seed.js` part 1 (idempotent): create the admin account from `ADMIN_EMAIL` and `ADMIN_PASSWORD`. Run with `npm run seed` (script defined in 1.1). Categories are seeded later, in task 3.1, after the Category model exists. (Category data is only ever created by the seed script and the admin API, never written into frontend files.) [15.1] *Verify:* `npm run seed` runs; admin can log in; running it twice creates no duplicate admin.

**Checkpoint:** all auth cases pass in Postman (the admin-route 403 and the blocked-login cases are checked in 7.1 and 7.2).

## Phase 3: Categories, products and orders model
- [ ] 3.1 `models/Category.js` and `GET /api/categories`. Extend `scripts/seed.js` (part 2, idempotent): seed the 6 categories Books & Notes, Electronics, Stationery, Accessories, Sports, Other as database documents (upsert by name). These names exist only in the seed script; every frontend page loads them from `GET /api/categories` (design 3). [12.6, 3.1, 15.1] *Verify:* after `npm run seed`, `GET /api/categories` returns the 6 names sorted by name; running the seed twice leaves exactly 6 categories and still one admin.
- [ ] 3.2 `models/Product.js` with validation and indexes. Required fields: `title`, `price`, `category`, `condition`, `seller`; optional: `description`, `image` (default `/img/placeholder.png`); `status` defaults to `available` (design 3). [2.2, 2.4] *Verify:* saving a product without any one of the five required fields is rejected by Mongoose.
- [ ] 3.3 `models/Order.js` with `productTitle`, `price`, `buyerName`, `sellerName` snapshots, `resolvedByAdmin` (default false), indexes and the partial unique index on pending `{buyer, product}`. (Created now because product delete and mark-sold touch orders.) [6.3, 6.5] *Verify:* in Atlas, two Pending orders for the same buyer and product are refused by the index; a Rejected plus a new Pending is allowed.
- [ ] 3.4 `middleware/upload.js` and `utils/files.js`: type, size, random names; `deleteImage` (accepts only `^/uploads/[a-f0-9]{32}\.(jpg|png|webp)$`, ignores missing files, never the placeholder or `/demo/` images) and `deleteImagesQuietly` (never throws, logs file names only). [2.3, 2.7, 13.8] *Verify:* oversize and non-image uploads are rejected with a clear message; `deleteImage('../server.js')`, the placeholder path and a `/demo/<name>.jpg` path do nothing.
- [ ] 3.5 `POST /api/products` (category validated against the DB, image optional). An admin caller is refused with 403 before any other work (design 4.1). If validation, the admin check or saving fails, delete the newly uploaded file. [2.1, 2.2, 2.4, 2.7] *Verify:* product with image appears in Atlas and the file is in `public/uploads`; a request that fails validation leaves no new file in `public/uploads`; the admin account gets 403 and leaves no file.
- [ ] 3.6 `GET /api/products/mine` (registered before `/:id`) and `GET /api/products/:id` with limited seller fields, 404 for malformed ids and 404 when the seller is blocked. [2.5, 4.1, 4.2, 4.5] *Verify:* `/products/mine` returns only the caller's products, any status, and 401 without a token; `/products/:id` returns the limited seller fields and no email or phone; malformed and unknown ids return 404 JSON. *Deferred to 7.2:* the 404 for a blocked seller's product (needs the admin block endpoint).
- [ ] 3.7 `PUT /api/products/:id`: owner only (admin and others get 403), blocked when sold. Save first; delete the old image only after the update succeeds; if the update fails, delete the new upload and keep the old file. [2.6, 2.7, 2.10] *Verify:* second user and admin both get 403; sold product gets 409 (test data: set that product's `status` to `sold` directly in Atlas; the mark-sold route is built in 6.4); a failed edit keeps the old image. (Price rule, design 3 and 5.5: editing `price` never changes the `price` of existing orders; this is checked again in task 6.1 once orders exist.)
- [ ] 3.8 `DELETE /api/products/:id` following design 5.5: owner or admin; owner refused with 409 when an Accepted order exists; transaction rejects pending orders and deletes the product but never deletes orders; the image is collected inside the transaction and deleted only after commit. [2.7, 2.8, 12.2] *Verify (no orders needed):* a third user gets 403; an unknown id gets 404; the owner deletes a product that has no orders, the document is gone and its image file is removed only after the commit; with a forced transaction failure the product and its image file both stay. *Deferred to 6.3* (needs order creation and acceptance, test data listed there): owner refused with 409 when an Accepted order exists; admin deletes a product that has an Accepted order and the order and its snapshots remain; deleting a product sets its Pending orders to Rejected.
- [ ] 3.9 `GET /api/products`: search, filters, sort whitelist, pagination, available only, sellers not blocked (`$nin` from `getBlockedSellerIds`), numeric handling per design 4.1. [3.2-3.6, 13.4] *Verify:* each filter, sort and special-character search (`(`, `.*`) behaves correctly; `q[$ne]=x` is ignored; `page=abc`, `page=0` and `limit=abc` fall back to the defaults and `limit=500` becomes 50; `minPrice=abc`, `maxPrice=-5` and `minPrice=100&maxPrice=50` each return 400 with an `errors` entry; `minPrice=` (empty) is ignored; only `available` products are listed (set one to `sold` in Atlas to check). *Deferred to 7.2:* a blocked seller's products vanish from the list and from the detail endpoint and return after unblocking.
- [ ] 3.10 Seed script part 3 (idempotent): demo users and 15-20 products. Sample images are stored in the tracked folder `public/demo/` and referenced as `/demo/<name>.<ext>`; products without a sample image use the placeholder. Nothing is written to `public/uploads/`. [15.1, 2.4] *Verify:* running `npm run seed` twice creates no duplicate users or products; demo products show their images; deleting a seeded product leaves its `public/demo/` file in place.

**Checkpoint:** product API complete in Postman (Accepted-order deletion cases are checked in 6.3, blocked-seller visibility in 7.2).

## Phase 4: Frontend foundation and auth pages
- [ ] 4.1 `style.css` (palette, cards, badges, spacing) and `placeholder.png`. [14.1]
- [ ] 4.2 `api.js` (design 6.1: `ApiError` with `message`, `status` and the full parsed `data`; `/auth/login` and `/auth/signup` exempt from session handling; 401 clears the session and redirects to login; 403 is re-checked with `GET /auth/me` and a blocked account is logged out and sent to `login.html?blocked=1`), `auth.js` (`getUser`, `setSession`, `requireLogin`, `requireUser`, `requireAdmin`, `logout`), `ui.js` (escape helper, toast, loading, empty state, card builder, price format, confirm helper). [1.6, 1.7, 1.9, 6.6, 13.5, 14.3] *Verify (browser, after 4.5 and with a throwaway call or the login page):* a 400 response keeps its body in `err.data` (for example `errors`); a wrong-password login produces a thrown error and no redirect or reload; an expired or invalid token on a protected call clears the session and redirects to login; an ordinary 403 (for example not the owner) does not log the user out. *Deferred to 7.2:* a user blocked by the admin while logged in is logged out on the next protected click and sees "Your account has been blocked." on `login.html`.
- [ ] 4.3 `cart.js`: per-account key `campuskart_cart_<userId>`, validation of stored data, 20-item limit, login required to add, `addToCart()` refuses for an admin session (design 5.2). [5.1-5.4, 5.7, 5.8] *Verify:* log in as account A, add items, log out, log in as account B on the same browser: B's cart is empty; log back in as A: items are still there; manually corrupting the stored value in dev tools does not crash the page.
- [ ] 4.4 `layout.js`: navbar by state and role (admin navbar stays Home, Products, Admin Panel, Profile, Logout, with no Sell or Cart, design 6.4), cart badge, footer. The chatbot widget is loaded at runtime and skipped silently when `chatbot.js` does not exist or does not register (design 6.1). [14.1, 14.4, 5.7, 9.1] *Verify:* with no `chatbot.js` present, every page loads with navbar and footer and no console error; admin and user navbars match design 6.4.
- [ ] 4.5 `signup.html` and `login.html` with client validation, `next` redirect and logout; the login form shows API errors in place and shows "Your account has been blocked." for `?blocked=1`. [1.1, 1.5, 1.6, 1.7, 1.9] *Verify in browser:* signup, login, logout; navbar changes; a wrong password shows the generic error on the same page without a redirect or reload. *Deferred to 7.2:* a blocked account's login (correct password) shows the blocked message, and `login.html?blocked=1` shows it too.
- [ ] 4.6 `profile.html`. [1.8]
- [ ] 4.7 `404.html`. [14.5, 4.5]

## Phase 5: Browsing and selling pages
- [ ] 5.1 `index.html`: hero search, category tiles loaded from `GET /api/categories` (no category names written in the HTML or JS), latest products. [3.1, 12.6] *Verify:* the 6 tiles appear after `npm run seed`; searching the project files under `public/` finds no hard-coded category name.
- [ ] 5.2 `products.html`: filters (offcanvas on mobile; the category filter options come from `GET /api/categories`), sort, pagination, empty state. [3.2-3.5, 3.7, 12.6, 14.2]
- [ ] 5.3 `product.html`: detail, sold badge, owner/admin handling (no Edit for admin), add to cart with login redirect (Add to Cart is hidden for the owner and for admins); a blocked seller's product shows the "not found" message. [4.1-4.5, 5.2, 5.4]
- [ ] 5.4 `add-product.html`: add and edit modes, image preview, validation, guarded with `requireUser()`; the category dropdown is filled from `GET /api/categories`. [2.1-2.4, 12.6]
- [ ] 5.5 `my-listings.html` (guarded with `requireUser()`): edit, delete (confirm), mark-sold buttons wired once the endpoint exists (task 6.4). [2.5, 2.6, 2.8]

**Checkpoint:** a user can sign up, add a product with an image, and browse, search and filter on desktop and a 360 px window.

## Phase 6: Cart and orders
- [ ] 6.1 `POST /api/orders` with per-item results and snapshots (`productTitle`, `price`, `sellerName`, `buyerName`). [6.2-6.6] An admin caller is refused with 403, and `productIds` containing duplicates is refused with 400 and `errors.productIds` before anything is processed (design 4.5, 5.3). *Verify (test data: seller S with two available products, buyer B; for the sold case set one product's `status` to `sold` in Atlas or use 6.4 later):* own product, sold product, unknown id and a duplicate pending order are each rejected with a reason (the blocked-seller case is *deferred to 7.2*); a tampered price in the body is ignored; `productIds: [A, A]` returns 400 with `errors.productIds` and creates no order; the admin account gets 403; after the seller edits the product's price, the existing order still shows the old price (design 5.5).
- [ ] 6.2 `GET /api/orders/mine` and `/incoming` with phone rules, snapshot fallback and the `resolvedByAdmin` boolean in every item (design 4.5). [2.8, 6.7, 6.8, 7.1, 7.6, 7.7, 12.7] *Verify (test data: orders created with 6.1; the accept route does not exist until 6.3, so set an order's `status` to `Accepted` or `Completed` directly in Atlas for this check):* every returned order has `resolvedByAdmin` (false by default); phone appears only for Accepted/Completed; a Pending order never includes one; after an admin deletes the product (3.8), an Accepted order still lists for buyer and seller with the snapshot title (`product: null`). *Deferred to 6.3:* the seller completing that order.
- [ ] 6.3 `PUT /api/orders/:id/status` using the transaction flow in design 5.4 (accept, including the blocked-buyer check), conditional updates for reject and complete. [7.2-7.5, 7.8] *Verify (test data: seller S, buyers B1 and B2, product P owned by S; B1 and B2 each create a Pending order for P through 6.1):* create 2 pending orders for one product; accept one, the other becomes Rejected and the product becomes sold; accepting twice, or Complete before Accept, returns 400; a non-seller gets 404; two parallel accept requests (two Postman runs or a short script) yield exactly one Accepted; force a failure at step (c) and confirm the order is not left Accepted.
  *Checks moved here from 3.8 and 6.2 (test data: product P with an image, owned by S; B1's order for P accepted by S above, so P is `sold` and the order is `Accepted`; a second product Q with a Pending order and no Accepted order; an admin account):*
  - S tries `DELETE /api/products/P` and gets 409; B1's and S's order lists (6.2) are unchanged.
  - The admin deletes P (200): P is gone, its image file is removed after the commit, and B1's order stays `Accepted` with `productTitle`, `price`, `buyerName` and `sellerName` intact and `product: null` in both order lists.
  - S then marks that order Completed (200) while `product` is null.
  - The owner deletes Q (no Accepted order): Q's Pending order becomes Rejected and is not deleted.
  - The blocked-buyer case (accepting returns 409 and leaves the order Pending; rejecting still works) is *deferred to 7.2*.
- [ ] 6.4 `PUT /api/products/:id/sold` with the ordered checks in design 5.5 (404, then 403, then 409, then the transaction that also rejects pending orders). [2.6, 2.9, 2.10] *Verify:* malformed id and unknown id give 404; non-owner and admin give 403; pending orders become Rejected on success; a second call gives 409 and changes nothing.
- [ ] 6.5 `cart.html` (guarded with `requireUser()`; fetch current data, flag unavailable items including sold items and blocked sellers' products (404), remove, total). [5.5, 5.6] *Verify:* sold and deleted products are flagged "no longer available" and cannot be ordered; remove and total work. *Deferred to 7.2:* a blocked seller's product is flagged the same way.
- [ ] 6.6 `checkout.html` (guarded with `requireUser()`; pickup notice, confirm, result summary read from the response, including `err.data.results` when the API answers 400 because no order was created; remove only the successfully ordered items from the user's cart). [6.1, 6.2, 6.6] *Verify:* when every item fails (for example all sold), the page still lists each item's reason and the cart is unchanged; with a mix, only the successful ids leave the cart.
- [ ] 6.7 `my-orders.html` and `incoming-orders.html` (both guarded with `requireUser()`) with accept/reject/complete buttons and badges; show the "buyer is blocked" message, the "Resolved by admin" label on both pages when `resolvedByAdmin` is true, and the snapshot title with a generic image when the product was deleted. [6.7, 6.8, 7.1, 7.6, 7.8] *Verify:* the two-account cycle works in the browser. *Deferred to 7.2:* the "buyer is blocked" message on the seller's Accept button.

**Checkpoint:** full buyer-seller order cycle works in the browser with two accounts, each with its own cart.

## Phase 7: Admin panel
- [ ] 7.1 `GET /api/admin/stats` and `GET /api/admin/users` (search, paging). [10.1, 10.2, 11.1] *Verify (first use of `middleware/admin.js` from 2.4):* a normal user gets 403 on both routes; the admin gets 200; a request without a token gets 401. Every admin route added in 7.2-7.5 is checked the same way (non-admin 403).
- [ ] 7.2 `PUT /api/admin/users/:id/block` (explicit boolean; changes only `isBlocked`) and `DELETE /api/admin/users/:id` with self/admin protection, Accepted-order restriction (409), transaction cascade that never deletes orders, image paths collected in the transaction and deleted only after commit (design 5.10). [11.2, 11.3, 11.4, 11.6] *Verify:* cannot block or delete self or another admin; blocking a seller hides their products and unblocking restores the available ones, with no order or product changed in Atlas; a user with an Accepted order returns 409 and none of their image files are deleted; after the order is Completed the delete succeeds, files are removed afterwards, pending orders involving the user become Rejected and completed orders remain.
  *Blocked-user checks moved here from Phases 2-6, now using the real block endpoint (test data: admin account; seller S with two available products P1 and P2; buyers B1 and B2 with Pending orders for P2; the pages from Phases 4-6 are available):*
  - **Visibility (from 3.6, 3.9):** after the admin blocks S, `GET /api/products` no longer lists P1 and P2 and `GET /api/products/:P1` returns 404 for a visitor, for B1 and for the admin; after unblocking, both reappear; no product or order changed in Atlas.
  - **Ordering (from 6.1):** while S is blocked, `POST /api/orders` for P1 reports "This seller is currently unavailable" and creates no order.
  - **Cart (from 6.5):** while S is blocked, B1's cart page flags P1 as no longer available.
  - **Blocked buyer (from 6.3, 6.7):** after B1 is blocked, S's Accept on B1's Pending order returns 409 "The buyer is blocked" (shown on `incoming-orders.html`) and the order stays Pending; S can still Reject it; an Accepted order of a blocked buyer can still be Completed by S.
  - **Blocked session (from 4.2):** B2 is logged in and the admin blocks B2; on B2's next protected click the session is cleared and `login.html` shows "Your account has been blocked."
  - **Blocked login (from 2.3, 4.5):** B2's login with the correct password returns 403 and the page shows the blocked message; with a wrong password the generic 401 message is shown (the account is not revealed as blocked). Remember the login limiter: restart the dev server before this run if earlier tests used many attempts (design 4.1).
- [ ] 7.3 `GET /api/admin/products` (includes blocked sellers' products, `seller.isBlocked`) and `GET /api/admin/orders` (status filter, `needsAction` filter and flag, `resolvedByAdmin`, paging, no phone numbers). [12.1, 12.3, 12.7]
- [ ] 7.4 `PUT /api/admin/orders/:id/resolve` following design 5.13: only Accepted orders whose seller is blocked; Completed keeps the product sold; Rejected sets it back to `available`; sets `resolvedByAdmin`; one transaction; snapshots untouched. [12.7] *Verify:* an order of a non-blocked seller, or one that is not Accepted, returns 409; resolving as Completed leaves the product sold; resolving as Rejected makes it `available` in Atlas but it stays hidden from the public list while the seller is blocked and reappears after unblocking; the order remains in both parties' lists with its snapshots; afterwards deleting the user succeeds.
- [ ] 7.5 Admin category API: list with `productCount`, create, rename, delete, with in-use protection (409). [12.4, 12.5, 12.6]
- [ ] 7.6 Admin pages `public/admin/dashboard.html` and `public/admin/users.html` with their scripts `public/admin/js/admin-dashboard.js` and `public/admin/js/admin-users.js` (loaded as `/admin/js/...`; shared scripts come from `/js/`, design 2), `requireAdmin()` guard and confirm dialogs. [10.1, 10.2, 11.1, 11.2, 11.5, 11.6] *Verify:* a logged-out visitor is redirected to login; a normal user is sent to home; the admin sees the counts and the user table.
- [ ] 7.7 Admin pages `public/admin/products.html` (delete only, no Edit, "Seller blocked" badge), `public/admin/orders.html` (filters, "Needs admin action" badge, Resolve button with confirm, "Resolved by admin" label) and `public/admin/categories.html`, with scripts `public/admin/js/admin-products.js`, `admin-orders.js` and `admin-categories.js` (loaded as `/admin/js/...`, design 2). [12.1-12.7] *Verify:* after the admin adds a new category, the home page tiles, the products filter and the add-product dropdown all show it without any code change; renaming or deleting a category that has products shows the 409 message.

**Checkpoint:** admin can manage everything from the browser.

## Phase 8: AI description generator
- [ ] 8.1 Install and confirm `@google/genai`; write `utils/gemini.js` (client, timeout, error mapping). [8.5]
- [ ] 8.2 `POST /api/ai/description` with validation, limits and the description rate limiter. [8.1, 8.3, 8.4] *Verify:* a title-less request gets 400; the 11th request within 10 minutes from the same IP gets 429 (run last, then restart the dev server, design 4.1).
- [ ] 8.3 "Generate description" button on `add-product.html` with loading state and error toast. [8.2, 8.4] *Verify:* three different products give sensible text; with an invalid key the form still works manually.

## Phase 9: AI shopping assistant
- [ ] 9.1 `POST /api/ai/assistant`: Gemini JSON extraction, validation, DB query, fallback search, rate limit. [9.2-9.8] Apply the blocked-seller exclusion to both the main and fallback queries. *Verify with Postman:* a blocked seller's product never appears in the results; "Mujhe 1500 tak ka scientific calculator chahiye", "cheap books for first semester", "sports items under 3000", gibberish, and a run with a wrong API key (fallback must still return results); the 21st request within 10 minutes from the same IP gets 429 (run last, then restart the dev server, design 4.1). These are five scenarios: four test messages (Roman Urdu calculator, cheap books, sports under 3000, gibberish) and the wrong-API-key run.
- [ ] 9.2 `chatbot.js` widget (registers itself so the runtime loader in `layout.js` can start it, design 6.1; no change to `layout.js` is needed), with product result cards, typing indicator, empty-result message and mobile layout. [9.1, 9.5, 9.7]
- [ ] 9.3 Tune the prompt using the four test messages listed in task 9.1 (the Roman Urdu calculator message, "cheap books for first semester", "sports items under 3000" and the gibberish message), then re-run all five scenarios of task 9.1 (the four messages plus the wrong-API-key run, which tests the fallback and needs no prompt tuning); record the final prompt in the README.

**Checkpoint:** "calculator under 1500" works from the widget on every page.

## Phase 10: Polish and security
- [ ] 10.1 Confirm Helmet CSP works with the CDN and no inline scripts remain; confirm all rate limits are applied. [13.3]
- [ ] 10.2 Review the security checklist item by item (hash, secrets, owner and admin checks, admin cannot edit listings, blocked users, validation, NoSQL operator inputs, upload limits, escaping, no secrets in logs, `.gitignore`, files deleted only after a successful commit and only through the path-checking helper, blocked sellers hidden everywhere including the assistant). [13.1-13.8]
- [ ] 10.3 Responsive and accessibility pass on all pages (360 px, 768 px, desktop; labels, alt text, focus). [14.2, 14.6]
- [ ] 10.4 Consistency pass: loading, empty and error states and toasts on every page. [14.3]
- [ ] 10.5 Final seed (`npm run seed`) with realistic data, demo images in `public/demo/` and demo accounts; document the reset steps. [15.1]
- [ ] 10.6 Restart the server first to clear the in-memory rate limiters, then run the full demo rehearsal following the demo flow, including a two-account cart check and a block, unblock and resolve-stuck-order run. [15.3, 5.3, 11.2, 12.7]

## Phase 11: Documentation and delivery
- [ ] 11.1 README: setup (Atlas required for transactions; Node LTS 20+ and the package majors), env variables, seed (`npm run seed`), run (`npm start` / `npm run dev`), demo flow, API list, a "Testing the rate limiters" note (counters are in server memory; restart the dev server to reset them, design 4.1), limitations, future work. [15.2]
- [ ] 11.2 Push to GitHub without `.env`; confirm a clean clone runs after `npm install` and `npm run seed`, and that the demo products show their images from the tracked `public/demo/` folder. [13.2, 15.1]
- [ ] 11.3 Write the viva notes in `docs/VIVA_NOTES.md` (repository root, created as an empty file in task 1.1, committed to Git), covering the design decisions: transactions, validated AI output, fallback search, per-account cart, files deleted only after commit, blocked-seller handling and stuck-order resolution. *Verify:* the file exists at that path and has a section for each topic.
- [ ] 11.4 (Optional) Deployment with Cloudinary for images and environment variables on the host.

---

## Traceability A: guide features to requirements, design and tasks

| Guide feature | Requirement | Design | Tasks |
|---|---|---|---|
| Signup, login, logout, profile, blocked users, bcrypt, JWT | 1 | 4.2, 5.1 | 2.1-2.5, 4.5, 4.6 |
| Add/edit/delete product, My Listings, mark sold, image upload | 2 | 3, 4.4, 5.5, 5.9 | 3.2, 3.4-3.8, 5.4, 5.5, 6.4 |
| Homepage, categories, search, filters, sort | 3 | 4.3, 4.4, 5.8, 5.12 | 3.1, 3.9, 5.1, 5.2 |
| Product detail with seller info | 4 | 4.4, 5.12, 6.3 | 3.6, 5.3 |
| Cart (separate per account) | 5 | 5.2, 6.1 | 4.3, 4.4, 5.3, 6.5 |
| Checkout (pay at pickup), My Orders, own/sold blocked | 6 | 4.5, 5.3 | 3.3, 6.1, 6.2, 6.6, 6.7 |
| Incoming orders, Accept / Reject / Complete, no double-selling | 7 | 4.5, 5.4, 5.11 | 1.4, 6.2, 6.3, 6.7 |
| AI Description Generator | 8 | 4.6, 5.6 | 8.1-8.3 |
| AI Shopping Assistant with fallback | 9 | 4.6, 5.7 | 9.1-9.3 |
| Admin dashboard, users, products, orders, categories | 10, 11, 12 | 4.3, 4.7, 5.10, 6.3 | 7.1-7.7 |
| Block/unblock behavior and stuck-order resolution (added after review) | 3.5, 4.5, 6.4, 7.8, 9.5, 11.2, 11.6, 12.1, 12.7 | 4.7, 5.12, 5.13 | 3.6, 3.9, 6.1, 6.3, 7.2-7.4, 7.7, 9.1 |
| Files deleted only after commit (added after review) | 2.7, 11.3, 13.8 | 5.5, 5.9, 5.10 | 1.4, 3.4, 3.5, 3.7, 3.8, 7.2 |
| Security checklist | 13 | 5.1, 5.9, 7 | 1.2, 1.3, 1.5, 2.x, 3.4, 10.1, 10.2 |
| Responsive professional UI | 14 | 6.1, 6.2, 6.4 | 4.1, 4.2, 4.4, 4.7, 10.3, 10.4 |
| Demo data, README, demo flow | 15 | 2, 5.9, 8, 9 | 1.1, 2.6, 3.1, 3.10, 10.5, 10.6, 11.1, 11.2 |
| Spec clarifications (added before development): admin role boundary, `resolvedByAdmin` in order lists, API wrapper rules (login 401, preserved 400 body, blocked-session logout), mark-sold error order, duplicate checkout ids, numeric filter rules, price-edit snapshot rule, required Product fields, pinned package versions, repository root, tracked demo images, `npm run seed`, tolerant chatbot loading | 1.6, 1.7, 2.1, 2.2, 2.4, 3.4, 4.4, 5.3, 6.2, 6.3, 6.6, 9.1, 12.7, 14.4, 15.1 | 3, 4.1, 4.4, 4.5, 5.3, 5.5, 5.8, 5.9, 6.1, 6.3, 6.4, 8 | 1.1, 1.3, 2.6, 3.1, 3.2, 3.4, 3.5, 3.7, 3.9, 3.10, 4.2-4.5, 5.3-5.5, 6.1, 6.2, 6.4-6.7, 9.2, 10.5, 11.1, 11.2 |
| Verification re-placement and test-data clarifications (second pass): checks moved to the task where their feature exists (admin-route 403 to 7.1; Accepted-order delete cases and seller Complete to 6.3; blocked-user checks to 7.2), rate-limit reset procedure, one admin script path, categories only from the database, viva notes file `docs/VIVA_NOTES.md` | 1.7, 2.8, 3.5, 4.5, 5.5, 6.4, 7.8, 10.1, 12.6, 13.3, 15.2 | 2, 3, 4.1, 6.3 | 1.1, 1.5, 2.3, 2.4, 3.1, 3.6-3.9, 4.2, 4.5, 5.1, 5.2, 5.4, 6.1-6.3, 6.5, 6.7, 7.1, 7.2, 7.6, 7.7, 8.2, 9.1, 9.3, 10.6, 11.1, 11.3 |

## Traceability B: every acceptance criterion to design and tasks

**Requirement 1**
| AC | Design | Tasks |
|---|---|---|
| 1.1 | 4.2 | 2.2, 4.5 |
| 1.2 | 4.2, 7 | 2.2, 2.5 |
| 1.3 | 3 (User), 4.2 | 2.1, 2.2 |
| 1.4 | 3 (User), 4.2 | 2.1, 2.2 |
| 1.5 | 4.2 | 2.3, 4.5 |
| 1.6 | 4.2, 6.1 | 2.3, 4.2, 4.5 |
| 1.7 | 4.2, 5.1, 6.1 | 2.3, 2.4, 4.2, 4.5, 7.2 |
| 1.8 | 4.2, 6.3 | 2.5, 4.6 |
| 1.9 | 5.2, 6.1 | 4.2, 4.5 |

**Requirement 2**
| AC | Design | Tasks |
|---|---|---|
| 2.1 | 4.1, 4.4 | 3.5, 5.4 |
| 2.2 | 3 (Product), 4.4 | 3.2, 3.5 |
| 2.3 | 5.9 | 3.4 |
| 2.4 | 3 (Product), 5.9 | 3.2, 3.5, 3.10, 4.1 |
| 2.5 | 4.4, 6.3 | 3.6, 5.5 |
| 2.6 | 4.4, 5.5 | 3.7, 6.4, 5.5 |
| 2.7 | 4.4, 5.5, 5.9 | 1.4, 3.4, 3.5, 3.7, 3.8 |
| 2.8 | 4.4, 5.5, 6.3 | 3.8, 5.5, 6.2, 6.3 |
| 2.9 | 5.5 | 6.4 |
| 2.10 | 4.4, 5.5 | 3.7, 6.1, 6.4 |

**Requirement 3**
| AC | Design | Tasks |
|---|---|---|
| 3.1 | 4.3, 6.3 | 3.1, 5.1 |
| 3.2 | 4.4, 5.8 | 3.9, 5.2 |
| 3.3 | 4.4, 5.8 | 3.9, 5.2 |
| 3.4 | 4.1, 4.4 | 1.3, 3.9, 5.2 |
| 3.5 | 4.4, 5.8, 5.12 | 1.3, 3.9, 7.2 |
| 3.6 | 5.8 | 1.3, 3.9 |
| 3.7 | 6.2, 6.3 | 5.2 |

**Requirement 4**
| AC | Design | Tasks |
|---|---|---|
| 4.1, 4.2 | 4.4 | 3.6, 5.3 |
| 4.3, 4.4 | 6.3 | 5.3 |
| 4.5 | 4.1, 4.4, 5.12 | 1.3, 3.6, 4.7, 5.3, 7.2 |

**Requirement 5**
| AC | Design | Tasks |
|---|---|---|
| 5.1 | 5.2 | 4.3 |
| 5.2 | 5.2, 6.3 | 4.3, 4.5, 5.3 |
| 5.3 | 5.2 | 4.3, 10.6 |
| 5.4 | 5.2 | 4.3, 5.3 |
| 5.5 | 5.12, 6.3 | 6.5, 7.2 |
| 5.6 | 6.3 | 6.5 |
| 5.7 | 5.2, 6.4 | 4.3, 4.4 |
| 5.8 | 5.2 | 4.3 |

**Requirement 6**
| AC | Design | Tasks |
|---|---|---|
| 6.1 | 6.3 | 6.6 |
| 6.2 | 4.5, 5.3 | 6.1, 6.6 |
| 6.3 | 3 (Order), 5.3, 5.5 | 3.3, 3.7, 6.1 |
| 6.4 | 5.3, 5.12 | 6.1, 7.2 |
| 6.5 | 3 (Order), 5.3 | 3.3, 6.1 |
| 6.6 | 4.5, 6.1 | 4.2, 6.1, 6.6 |
| 6.7 | 4.5 | 6.2, 6.7 |
| 6.8 | 4.5, 5.11 | 6.2, 6.7 |

**Requirement 7**
| AC | Design | Tasks |
|---|---|---|
| 7.1 | 4.5 | 6.2, 6.7 |
| 7.2 | 5.4 | 6.3 |
| 7.3 | 5.4 | 1.4, 6.3 |
| 7.4 | 5.4 | 6.3 |
| 7.5 | 5.4 | 6.3 |
| 7.6 | 4.5, 5.11 | 6.2, 6.7 |
| 7.7 | 5.11 | 6.2 |
| 7.8 | 4.5, 5.4 | 6.3, 6.7, 7.2 |

**Requirement 8**
| AC | Design | Tasks |
|---|---|---|
| 8.1, 8.3 | 4.6, 5.6 | 8.2 |
| 8.2 | 6.3 | 8.3 |
| 8.4 | 4.6, 5.6 | 8.2, 8.3 |
| 8.5 | 5.6, 8 | 1.1, 8.1 |

**Requirement 9**
| AC | Design | Tasks |
|---|---|---|
| 9.1 | 6.1, 6.3 | 4.4, 9.2 |
| 9.2-9.4 | 5.7 | 9.1 |
| 9.5 | 4.6, 5.7, 5.12 | 9.1, 9.2 |
| 9.6 | 5.7 | 9.1 |
| 9.7 | 4.6 | 9.1, 9.2 |
| 9.8 | 4.1 | 1.5, 9.1 |

**Requirement 10**
| AC | Design | Tasks |
|---|---|---|
| 10.1 | 5.1, 4.7, 6.3 | 2.4, 7.1, 7.6 |
| 10.2 | 4.7, 6.3 | 7.1, 7.6 |

**Requirement 11**
| AC | Design | Tasks |
|---|---|---|
| 11.1 | 4.7, 6.3 | 7.1, 7.6 |
| 11.2 | 4.7, 5.12 | 3.9, 7.2, 7.6 |
| 11.3 | 5.9, 5.10 | 1.4, 7.2 |
| 11.4 | 4.7, 5.10 | 7.2 |
| 11.5 | 6.3 | 7.6 |
| 11.6 | 4.7, 5.10, 5.13 | 7.2, 7.4, 7.6 |

**Requirement 12**
| AC | Design | Tasks |
|---|---|---|
| 12.1 | 4.7, 6.3 | 7.3, 7.7 |
| 12.2 | 4.4, 4.7, 5.5 | 3.7, 3.8, 7.7 |
| 12.3 | 4.7, 6.3 | 7.3, 7.7 |
| 12.4 | 4.3 | 7.5, 7.7 |
| 12.5 | 4.3 | 7.5, 7.7 |
| 12.6 | 3, 4.3, 6.3 | 3.1, 5.1, 5.2, 5.4, 7.5, 7.7, 9.1 |
| 12.7 | 3 (Order), 4.5, 4.7, 5.13, 6.3 | 3.3, 6.2, 6.7, 7.3, 7.4, 7.7 |

**Requirement 13**
| AC | Design | Tasks |
|---|---|---|
| 13.1 | 5.1 | 2.4 |
| 13.2 | 7, 8 | 1.1, 1.2, 11.2 |
| 13.3 | 4.1, 7 | 1.2, 1.5, 2.3, 8.2, 9.1, 10.1 |
| 13.4 | 4.1, 7 | 1.2, 1.3, 2.2, 3.9, 10.2 |
| 13.5 | 6.1 | 4.2, 10.2 |
| 13.6 | 4.1 | 1.3 |
| 13.7 | 7 | 10.2 |
| 13.8 | 5.9 | 3.4, 10.2 |

**Requirement 14**
| AC | Design | Tasks |
|---|---|---|
| 14.1 | 6.2 | 4.1, 4.4 |
| 14.2 | 6.2 | 5.2, 10.3 |
| 14.3 | 6.2 | 4.2, 10.4 |
| 14.4 | 4.1, 6.4 | 3.5, 4.4, 6.1 |
| 14.5 | 6.3 | 4.7 |
| 14.6 | 6.2 | 10.3 |

**Requirement 15**
| AC | Design | Tasks |
|---|---|---|
| 15.1 | 2, 5.9, 8 | 1.1, 2.6, 3.1, 3.10, 10.5, 11.2 |
| 15.2 | 4.1, 8, 9 | 11.1 |
| 15.3 | 6.3 | 10.6 |

---

## Post-specification additions

The following work was completed after the original specification and task list were finalised. It is documented here for completeness.

### UI/UX redesign (complete)
Full visual redesign of all pages to match a purple / indigo / lavender design theme:
- Shared design system in `public/css/style.css` (Bootstrap variables, pill buttons, 12 px inputs, card styles, pagination, admin table styles).
- Redesigned navbar with inline SVG icons for every link (`layout.js`), active-link underline, mobile menu.
- Redesigned hero section on the homepage with a gradient panel, improved search bar and a decorative illustration.
- Responsive category tiles with icon-above-label layout on phones.
- Consistent product card images using `object-fit: contain` on a lavender background.
- Redesigned AI assistant chat window (new header with avatar, purple input bar, circular send button, open/close animation).
- Login and signup pages redesigned as centred cards with an icon header.
- Empty cart state centred on the full page width.
- Mobile and responsive audit at 320–1440 px; all pages pass with no horizontal overflow.
- Login icon in the navbar changed to an arrow-into-person icon to distinguish it from the logout icon.

### Dynamic category icon system (`public/js/category-icons.js`) (complete)
A shared browser-side icon engine that derives a category icon from the category name automatically:
- 142 Lucide-style inline SVG icons, 142 rule groups, 2 029 normalised terms.
- Matching pipeline: Unicode normalisation → plural reduction → phrase scoring → typo tolerance → partial/prefix match → generic tag fallback.
- Loaded on the homepage and the admin categories page; both use the same resolver.
- Admin categories table shows the correct icon in every row.
- Live preview while the admin types a new category name or renames one.
- Icons are **not** stored in the database; they are computed from the name at render time.
- Automated regression tests: `tests/category-icons.test.js` — 1 758 assertions, 0 failed on the last run.
