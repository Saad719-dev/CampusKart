# CampusKart: Requirements

A web marketplace for university students to buy and sell new or used items, with an AI Shopping Assistant. Individual semester project (Web Frameworks).

## Scope

**In scope:** responsive website, two roles (User = buyer and seller, Admin), image upload, AI description generator, AI shopping assistant, per-account cart (browser), pay-at-pickup orders, admin panel.

**Out of scope:** online payment, delivery tracking, native mobile app, wishlist, ratings and reviews, recommendations, notifications, dark mode, complaint/report button, password change or reset, buyer-side order cancellation (see "Future Work").

**Language:** UI text, code comments and documents are in English. The AI assistant accepts English and Roman Urdu input.

## Glossary

- **Listing / Product:** one unique item for sale. There is no quantity; each listing is a single item.
- **Order:** a buyer's request to purchase one product. A cart with N items creates N orders.
- **Status values:** Product = `available` / `sold`. Order = `Pending` / `Accepted` / `Rejected` / `Completed`.
- **Active order:** an order with status `Accepted` (agreed but not yet `Completed`).
- **Snapshot:** a value copied into an order when it is created (`productTitle`, `price`, `buyerName`, `sellerName`) so history stays readable if the product or user later changes or is deleted.
- **Transaction:** a MongoDB transaction (through a Mongoose session). All changes inside it succeed together or none are saved.
- **Blocked seller's listing:** a product whose seller is blocked. It stays in the database unchanged but is hidden from public views and cannot be ordered.
- **Stuck order:** an `Accepted` order whose seller is blocked. The seller cannot log in to complete it, so only an admin can resolve it.
- **System:** the CampusKart backend and frontend together.

---

## Requirement 1: Authentication and profile

**User story:** As a student, I want to create an account and log in, so that I can buy and sell safely.

Acceptance criteria:
1. WHEN a visitor submits name, email, password, phone and department with valid values, THE System SHALL create a User with role `user` and return a JWT.
2. THE System SHALL ignore any `role`, `isBlocked` or similar privileged field sent in a signup or profile request.
3. THE System SHALL reject signup when a field is empty, not a string, the email format is invalid, the email already exists (case-insensitive), the phone is not 7-15 digits, or the password has fewer than 8 characters.
4. THE System SHALL store only a bcrypt hash of the password and SHALL never return the hash in any response.
5. WHEN valid credentials are submitted, THE System SHALL return a JWT that expires in 7 days.
6. WHEN the email or password is wrong, THE System SHALL return one generic message that does not reveal whether the email exists.
7. IF the user is blocked, THEN THE System SHALL refuse login (after the password is verified) AND SHALL refuse every later request made with that user's existing token.
8. WHEN a logged-in user opens the profile page, THE System SHALL show their details and allow editing name, phone and department only.
9. WHEN a user logs out, THE System SHALL remove the token and user data from the browser and redirect to the home page. (The user's cart is not deleted; see Requirement 5.)

## Requirement 2: Seller listings

**User story:** As a seller, I want to add and manage my listings, so that other students can buy my items.

Acceptance criteria:
1. WHEN a logged-in user submits title, price, category, condition and optionally a description and image, THE System SHALL create a Product with status `available` owned by that user.
2. THE System SHALL validate: title is required (max 100 characters), price is a positive number, category exists in the database, condition is one of New / Like New / Used, description max 1000 characters.
3. THE System SHALL accept only JPG, PNG or WEBP images up to 2 MB, check both mimetype and extension, and save them under random file names.
4. IF no image is uploaded, THEN THE System SHALL show a default placeholder image.
5. WHEN a user opens My Listings, THE System SHALL show only their own products (any status) with status and edit, delete and mark-sold actions.
6. THE System SHALL allow editing and marking sold only for the product's owner. No other user, including an admin, can edit another user's listing.
7. THE System SHALL allow deleting a product only for its owner, or for an admin (moderation of inappropriate listings). WHEN an image is replaced or a product is deleted, THE System SHALL delete the old image file only after the database change has been committed successfully. IF the database change fails, THEN no existing image file SHALL be deleted, and a newly uploaded file from that failed request SHALL be removed.
8. IF a product has an `Accepted` order, THEN THE System SHALL refuse deletion by its owner (409) until the order is `Completed`. WHEN a product is deleted, THE System SHALL set its `Pending` orders to `Rejected` in the same transaction. THE System SHALL NEVER delete an order because its product was deleted. An admin deleting a product for moderation SHALL be allowed even if it has an `Accepted` order; that order keeps its snapshots, stays visible to its buyer and seller according to their permissions, and the seller can still mark it `Completed`.
9. WHEN a seller marks a product sold, THE System SHALL, in one transaction, set its status to `sold` and set its `Pending` orders to `Rejected`.
10. IF a product is `sold`, THEN THE System SHALL not allow editing it or placing orders on it.

## Requirement 3: Browse, search, filter and sort

**User story:** As a buyer, I want to find items quickly, so that I can buy what I need.

Acceptance criteria:
1. THE Home page SHALL show the latest available products, the 6 categories (Books & Notes, Electronics, Stationery, Accessories, Sports, Other) and a search box.
2. THE products list SHALL support keyword search (title and description, case-insensitive) and category, condition, minimum price and maximum price filters.
3. THE products list SHALL support sorting by latest, price low to high and price high to low.
4. THE products list SHALL be paginated (default 12 per page, max 50) and report the total count.
5. THE products list SHALL show only `available` products whose seller is not blocked.
6. THE System SHALL escape the keyword so that special characters are treated as plain text, and SHALL ignore non-string query values.
7. WHEN no product matches, THE page SHALL show an empty-state message with a link to clear the filters.

## Requirement 4: Product detail

**User story:** As a buyer, I want to see full item details and who is selling it.

Acceptance criteria:
1. THE detail page SHALL show image, title, price, condition, category, description, posted date and the seller's name and department.
2. THE System SHALL NOT show the seller's email or phone on the detail page.
3. IF the product is sold, THEN THE page SHALL show a "Sold" badge and disable Add to Cart.
4. IF the viewer owns the product, THEN THE page SHALL hide Add to Cart and show Edit instead. (Admins viewing another user's product see no Edit button.)
5. IF the id is unknown or malformed, or the product belongs to a blocked seller, THEN THE System SHALL return 404 and the page SHALL show a friendly "not found" message. (Admins see blocked sellers' products in the admin products list instead.)

## Requirement 5: Cart (separate for each account)

**User story:** As a buyer, I want to collect items before checkout, without mixing my cart with other accounts on the same computer.

Acceptance criteria:
1. THE cart SHALL be stored in the browser (`localStorage`) as a list of product ids under a key that includes the logged-in user's id (`campuskart_cart_<userId>`); no cart data is stored on the server.
2. THE System SHALL require login to add to the cart; a logged-out visitor who clicks Add to Cart SHALL be sent to the login page and returned to the product afterwards.
3. THE cart SHALL only be readable when a user is logged in, and SHALL only return that user's own list. WHEN another account logs in on the same browser, THE System SHALL show that account's own cart (empty if it has none), never the previous account's.
4. WHEN a user adds an item, THE System SHALL prevent duplicates, the user's own products and sold products, and SHALL limit the cart to 20 items.
5. THE cart page SHALL load current product data from the server and flag items that are no longer available, including sold items and items whose seller is blocked.
6. THE user SHALL be able to remove items and see a total price.
7. THE navbar SHALL show the cart count of the current user only.
8. THE cart code SHALL ignore corrupted or invalid stored data (non-array, invalid ids, duplicates) instead of failing.

## Requirement 6: Checkout and placing orders

**User story:** As a buyer, I want to place an order and pay at campus pickup.

Acceptance criteria:
1. THE checkout page SHALL state clearly that payment is cash on pickup inside the campus.
2. WHEN the buyer confirms, THE System SHALL create one `Pending` order per cart item (max 20), then remove the successfully ordered items from that user's cart.
3. THE System SHALL read price, seller, `productTitle`, `sellerName` and `buyerName` from the database, never from the request body.
4. IF a product is the buyer's own, is `sold`, does not exist, or belongs to a blocked seller, THEN THE System SHALL reject that item with a clear reason and still process the remaining items.
5. IF the buyer already has a `Pending` order for the same product, THEN THE System SHALL reject the duplicate (enforced by a database unique index, not only by code).
6. THE System SHALL return a per-item result so the page can show which orders succeeded and which failed.
7. WHEN a buyer opens My Orders, THE System SHALL list their orders with product, price, seller name and status, newest first.
8. IF an order is `Accepted` or `Completed`, THEN THE My Orders page SHALL show the seller's phone number for pickup arrangement.

## Requirement 7: Seller order handling (no double-selling)

**User story:** As a seller, I want to accept, reject and complete orders, so that I can sell my items.

Acceptance criteria:
1. WHEN a seller opens Incoming Orders, THE System SHALL list orders for their products with product, price, buyer name, buyer department and status, newest first.
2. THE System SHALL allow only these transitions, only by the order's seller: `Pending → Accepted`, `Pending → Rejected`, `Accepted → Completed`. All other transitions SHALL return 400.
3. WHEN a seller accepts an order, THE System SHALL, in one transaction: (a) set the order to `Accepted`, (b) set the product to `sold` only if it is still `available`, and (c) set every other `Pending` order for that product to `Rejected`. If any step fails, nothing SHALL be saved.
4. IF the product is no longer `available` when accepting, THEN THE System SHALL roll the transaction back, return 409, and then set that order to `Rejected`.
5. WHEN two requests try to accept different orders for the same product at the same time, THE System SHALL accept at most one and reject or fail the other.
6. IF an order is `Accepted` or `Completed`, THEN THE Incoming Orders page SHALL show the buyer's phone number to the seller.
7. THE System SHALL never return phone numbers for orders that are `Pending` or `Rejected`.
8. IF the order's buyer is blocked, THEN THE System SHALL refuse to accept the order (409); the seller can still reject it.

## Requirement 8: AI description generator

**User story:** As a seller, I want AI to draft a description, so that I can publish faster.

Acceptance criteria:
1. WHEN a logged-in seller clicks "Generate description" with a title (and optionally category, condition and price), THE System SHALL call Gemini from the backend and return a short, honest 2-3 sentence description.
2. THE page SHALL place the result into the description box so the seller can edit it before publishing.
3. THE System SHALL require a title and limit each input field's length.
4. IF Gemini fails or times out, THEN THE System SHALL return a friendly error and the seller SHALL still be able to write the description manually.
5. THE Gemini API key SHALL exist only in the backend `.env` file.

## Requirement 9: AI shopping assistant

**User story:** As a student, I want to describe what I need in my own words, so that I can find matching items.

Acceptance criteria:
1. THE System SHALL show a chat widget on every page, usable by logged-out and logged-in users.
2. WHEN a user sends a message (max 300 characters), THE backend SHALL ask Gemini to return JSON with `category`, `keyword` and `maxPrice`, understanding English and Roman Urdu (for example "Mujhe 1500 tak ka scientific calculator chahiye").
3. THE System SHALL validate the AI output: `category` must be one of the existing categories or null, `keyword` a short string or null, `maxPrice` a positive number or null. Invalid values SHALL be discarded.
4. THE System SHALL build the database query itself from the validated values; AI output is never inserted into the query directly.
5. THE assistant SHALL show up to 8 matching real listings as cards, taken only from MongoDB, and only `available` products whose seller is not blocked.
6. IF the AI call fails, returns invalid JSON, or the AI-based query finds nothing, THEN THE System SHALL fall back to a normal keyword search using the user's original text.
7. IF still nothing matches, THEN THE assistant SHALL say so politely and suggest browsing categories.
8. THE endpoint SHALL be rate limited per IP to protect the free Gemini quota.

## Requirement 10: Admin dashboard

**User story:** As an admin, I want an overview of the platform.

Acceptance criteria:
1. THE System SHALL allow only users with role `admin` to access admin pages and endpoints (others get 403; logged-out users are redirected to login).
2. THE dashboard SHALL show total users, total products (with available and sold counts), and total orders (with a count per order status).

## Requirement 11: Admin user management

**User story:** As an admin, I want to control user accounts.

Acceptance criteria:
1. THE admin users page SHALL list users (paginated, searchable by name or email) with name, email, department, role and blocked state.
2. WHEN the admin blocks or unblocks a user, THE System SHALL set `isBlocked` to the requested value and SHALL NOT change any product or order data. WHILE a seller is blocked, their listings are hidden from the public. WHEN they are unblocked, their listings that are still `available` SHALL become visible again. Existing order history SHALL be preserved.
3. WHEN the admin deletes a user, THE System SHALL, in one transaction, delete that user's products, set every `Pending` order involving the user (as buyer or seller) to `Rejected`, and delete the user. Completed and rejected order history SHALL be kept, readable through the order snapshots. THE System SHALL NEVER delete orders. Image files of the deleted products SHALL be removed only after the transaction commits successfully, and no file SHALL be removed if the transaction fails.
4. THE System SHALL NOT allow an admin to block or delete their own account, or to delete or block another admin.
5. THE System SHALL ask for confirmation in the UI before deleting.
6. IF the user has any `Accepted` order (as buyer or seller) that is not yet `Completed`, THEN THE System SHALL refuse to delete the user (409) with a message naming the reason. Blocking such a user remains allowed. To remove a blocked seller who has stuck orders, the admin first resolves those orders (Requirement 12.7).

## Requirement 12: Admin products, orders and categories

**User story:** As an admin, I want to remove bad listings and manage categories.

Acceptance criteria:
1. THE admin products page SHALL list all products (any status, including those of blocked sellers, filterable by status, paginated) with seller details and a "Seller blocked" indicator.
2. THE admin SHALL be able to delete any product for moderation, even one with an `Accepted` order (following the Requirement 2.7 and 2.8 rules for orders and images), but SHALL NOT be able to edit another user's listing; the admin UI SHALL show no Edit button for other users' products.
3. THE admin orders page SHALL list all orders with buyer, seller, product, price and status, filterable by status and by "needs admin action", and paginated. Orders are read-only except for the resolution in 12.7.
4. THE admin SHALL be able to add, rename and delete categories.
5. THE System SHALL refuse to delete or rename a category that is used by existing products, with a clear message (409).
6. THE category list used by the product form, filters, home page and AI prompt SHALL come from the database.
7. WHEN an order is `Accepted` and its seller is blocked (a stuck order), THE admin orders page SHALL flag it "Needs admin action" and THE admin SHALL be able to resolve it as `Completed` or `Rejected` in one transaction, marking it `resolvedByAdmin`:
   - Resolving as `Completed` SHALL leave the product `sold`.
   - Resolving as `Rejected` SHALL set the product back to `available` if it still exists. It SHALL stay hidden from the public for as long as its seller is blocked (Requirement 3.5).
   - THE System SHALL refuse to resolve any order that is not `Accepted` with a blocked seller (409), SHALL keep all order snapshots, and SHALL never delete the order.

## Requirement 13: Security and validation

Acceptance criteria:
1. Protected routes SHALL require a valid JWT; admin routes SHALL additionally require role `admin`.
2. THE JWT secret, database URI and Gemini key SHALL be read from environment variables; `.env` and `node_modules` SHALL be in `.gitignore`; a `.env.example` SHALL list required variables without real values. THE server SHALL refuse to start if `MONGO_URI` or `JWT_SECRET` is missing.
3. THE System SHALL send security headers (Helmet) and rate limit login/signup, AI endpoints and (loosely) the whole API.
4. THE System SHALL validate all input on the server (type is string/number as expected, lengths, ObjectId format, whitelisted fields only, JSON body size limit) regardless of frontend checks, so that values such as `{"$gt": ""}` cannot act as query operators.
5. THE frontend SHALL render user-provided text with `textContent` or an escape helper, never raw `innerHTML`.
6. THE System SHALL return errors as JSON `{ "message": "...", "errors": { field: "..." } }` (`errors` only for form validation) with correct status codes (400, 401, 403, 404, 409, 429, 502, 500) and SHALL not expose stack traces or internal details.
7. THE System SHALL not log passwords, tokens or API keys.
8. THE System SHALL delete uploaded files only through one helper that accepts only paths inside the uploads folder and never the placeholder image, and that does not make a request fail if a file is already missing.

## Requirement 14: User interface and responsiveness

Acceptance criteria:
1. THE site SHALL use Bootstrap 5 with one consistent palette, typography, product card style, navbar and footer on all pages.
2. THE pages SHALL be usable on phone (360 px), tablet and desktop widths.
3. THE UI SHALL show loading indicators, empty states, form validation messages and success/error toasts.
4. THE navbar SHALL change by state: visitor (Login/Signup), user (My Listings, Incoming Orders, My Orders, Cart, Profile, Logout), admin (Admin Panel plus Profile and Logout).
5. THE site SHALL include a friendly 404 page.
6. Images SHALL have alt text and form inputs SHALL have labels.

## Requirement 15: Demo readiness and documentation

Acceptance criteria:
1. A seed script SHALL (idempotently) create the admin account, the 6 categories, a few demo users and 15-20 demo products across categories and price ranges.
2. THE README SHALL explain setup, environment variables, seeding, running and the demo flow.
3. THE project SHALL support the demo flow: signup/login → add product with AI description → second account search and filters → chatbot "calculator under 1500" → cart and order → seller accepts → buyer sees status → admin dashboard.

---

## Decisions on unspecified behavior

- Blocking a seller hides their listings from the public without changing any data; unblocking restores the ones still `available`.
- `Pending` orders of a blocked seller stay `Pending` until the seller is unblocked or deleted (deletion rejects them). Blocking does not change them.
- A `Pending` order from a blocked buyer cannot be accepted, but the seller can reject it. An `Accepted` order of a blocked buyer can still be completed by the seller.
- Names inside orders use the snapshot taken at order time and are not updated if a user later edits their profile.
- JWT logout is client-side only (token discarded); the token expires after 7 days.

## Future Work (not implemented)

Real payment gateway, ratings and reviews, wishlist, recommendations, notifications, dark mode, report button, buyer cancellation of orders, password change/reset, mobile app, optional Cloudinary image hosting and live deployment.
