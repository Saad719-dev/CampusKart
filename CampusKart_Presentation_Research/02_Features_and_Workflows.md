# CampusKart — Features and Workflows

This document describes behavior present in the inspected source. “User” means the database role `user`, which can be both buyer and seller. Admin accounts have separate restrictions.

## Feature inventory

### 1. Registration, login, and profile

- **What / who:** Visitors create an account; users and admins sign in. A signed-in person may view their own profile and update name, phone, and department.
- **How:** `POST /api/auth/signup` validates the fields, normalizes email, hashes the password, creates a default `user` account, and returns a JWT. `POST /api/auth/login` verifies the bcrypt hash and returns the same kind of token. `GET/PUT /api/auth/me` operate on the authenticated account.
- **Why it matters:** Enables protected listing, cart/order, and admin functions while tying ownership to the signed-in identity.
- **Boundaries:** Signup does not accept a client-selected role or block flag. Profile update does not change email, password, role, or block state. No password reset, email verification, or campus identity verification is implemented.
- **Sources:** `routes/auth.js`, `models/User.js`, `middleware/auth.js`, `public/js/auth.js`, `public/js/login.js`, `public/js/signup.js`, `public/js/profile.js`.

### 2. Roles and blocked accounts

- **What / who:** Roles are `user` and `admin`; `isBlocked` is a user account flag. Administrators can block/unblock non-admin users.
- **How:** Every protected API request verifies a bearer token, reloads the current user from MongoDB, and checks current role/block state. A blocked account receives 403. Public product browsing and the AI assistant exclude blocked sellers; a direct product detail request for a blocked seller's listing returns 404.
- **Why it matters:** Blocking takes effect for existing tokens and prevents blocked sellers' inventory from being publicly presented. Stuck accepted orders are visible to admins for resolution.
- **Boundary:** Blocking does not automatically delete listings or every order. The admin resolves a stuck order only when it is `Accepted` and its seller is blocked.
- **Sources:** `middleware/auth.js`, `middleware/admin.js`, `utils/blockedSellers.js`, `routes/products.js`, `routes/ai.js`, `routes/admin.js`.

### 3. Product listing and management

- **What / who:** A signed-in non-admin user can create a listing; its owner can edit an available listing, mark it sold, or delete it. Admins can delete any product for moderation.
- **How:** A product includes title, optional description, positive price, existing category name, condition (`New`, `Like New`, `Used`), optional image, seller reference, status (`available` or `sold`), and timestamps. Seller ID and initial status come from server-side identity/defaults, not trusted request fields.
- **Why it matters:** Supports reuse and exchange of student items and provides the facts buyers need to assess a listing.
- **Boundaries:** Each product is one item; there is no quantity or inventory count. Sold products cannot be edited or ordered. Sellers cannot edit another user's listing. Admins are specifically refused edits and mark-sold actions.
- **Sources:** `models/Product.js`, `routes/products.js`, `public/add-product.html`, `public/js/add-product.js`, `public/my-listings.html`, `public/js/my-listings.js`.

### 4. Product images

- **What / who:** A seller may attach one optional photo while creating or editing a listing.
- **How:** Multer checks the filename extension and reported MIME type agree for JPG/JPEG, PNG, or WEBP; limits the image to 2 MiB and one file; generates a random filename; and writes to `public/uploads/`. The public Express static server serves it. Listings without an upload use `/img/placeholder.png`; seeded demo listings refer to tracked `/demo/` SVGs.
- **Why it matters:** Gives buyers a visual reference while protecting the server from the original filename being used as a path.
- **Boundaries:** Uploads are stored on local disk, not cloud object storage. The code checks extension/MIME agreement; this report does not claim independent content/magic-byte validation. Uploaded files may be lost when a host's ephemeral disk is reset.
- **Sources:** `middleware/upload.js`, `utils/files.js`, `models/Product.js`, `server.js`, `public/img/`, `public/demo/`.

### 5. Categories and dynamic icons

- **What / who:** Buyers browse/filter by category; sellers choose a category; admins add, rename, and delete categories.
- **How:** Category names come from `GET /api/categories`; product documents store the category **name as text**, not a category ObjectId. Product routes verify a selected name exists. An admin cannot rename/delete a category while products use its name. The browser-side `public/js/category-icons.js` derives an outline SVG from the category name; icon data is not stored in MongoDB. The current icon registry reports 142 icon keys/rule groups and has explicit generic fallback behavior.
- **Why it matters:** Makes browsing more scannable while allowing the admin to maintain the category set without a frontend list hard-coded per page.
- **Boundary:** Category management has a documented check-then-write race: a product could be added immediately after the “in use” check. Category renames are not a transaction and do not rewrite products.
- **Sources:** `models/Category.js`, `routes/categories.js`, `routes/admin.js`, `public/js/category-icons.js`, `tests/category-icons.test.js`.

### 6. Search and browsing

- **What / who:** Visitors and signed-in people can search and browse public listings.
- **How:** The home page shows category tiles and up to eight latest products. The products page supports case-insensitive text matching over title/description, category, condition, minimum/maximum price, sorting (`latest`, `price_asc`, `price_desc`), and pagination. The API defaults to 12 items per page and caps page size at 50. Only available listings from non-blocked sellers appear in the public list.
- **Why it matters:** Helps a student locate relevant products without knowing the seller or exact category route.
- **Boundary:** The Product text index exists in the schema, but the inspected listing query builds escaped regular expressions; do not claim that the text index powers current search. Search is not a recommendation engine.
- **Sources:** `routes/products.js`, `models/Product.js`, `public/index.html`, `public/js/home.js`, `public/products.html`, `public/js/products.js`.

### 7. Product details

- **What / who:** Any visitor may open a product page. It shows the image, price, condition, category, description, posted date, seller name, and department.
- **How:** The page calls `GET /api/products/:id`. The server does not return the seller's phone, email, or password in the public detail response. Buyers can add an available listing to their cart; owners get an edit link; admins get no cart/edit action; sold items show a sold state.
- **Why it matters:** Provides context before the student commits to an order request.
- **Sources:** `routes/products.js`, `public/product.html`, `public/js/product.js`.

### 8. Browser-local shopping cart

- **What / who:** A signed-in non-admin user can collect up to 20 product IDs in their cart.
- **How:** `public/js/cart.js` stores an ID-only JSON array in `localStorage` under an account-specific key. On the cart page, each product is reloaded from the server to display current data and price. Sold, unavailable, own-listing, and temporary-load-error states are distinguished. Only available items count in the displayed total.
- **Why it matters:** Makes it possible to review several desired items before checkout.
- **Boundary:** The cart is not stored on the server and is not shared across browsers/devices. The client stores IDs, not prices; checkout never trusts a client-supplied price.
- **Sources:** `public/js/cart.js`, `public/js/cart-page.js`, `public/cart.html`, `public/js/layout.js`.

### 9. Checkout and pay-at-pickup orders

- **What / who:** A signed-in non-admin user can submit a request for one to 20 distinct product IDs.
- **How:** Checkout refreshes product data, then sends IDs to `POST /api/orders`. The server loads product, seller, buyer, and price from MongoDB and creates one `Pending` order per eligible product. The screen says payment is cash on campus pickup. The request processes items individually: one refused product need not block other products, and only successful results are removed from the browser cart.
- **Why it matters:** Creates a traceable request without requiring online payment.
- **Boundaries:** There is no payment collection, payment status, shipping, pickup scheduling, or all-items atomic checkout. Partial success is possible. Pending orders do not reserve the product; a seller acceptance performs the inventory claim.
- **Sources:** `routes/orders.js`, `models/Order.js`, `utils/transaction.js`, `public/checkout.html`, `public/js/checkout.js`.

### 10. Buyer order history and seller order management

- **What / who:** Buyers see their own order history; sellers see incoming orders for their products.
- **How:** `GET /api/orders/mine` and `/incoming` scope results using the authenticated user's ID and paginate. Buyers have no order action buttons. Sellers may move `Pending` to `Accepted` or `Rejected`, then `Accepted` to `Completed`. Accepting atomically marks the product sold and rejects other pending orders for that product. Phone numbers are only included for counterparties when order status is `Accepted` or `Completed`.
- **Why it matters:** Gives each side status visibility and an explicit, seller-controlled handoff lifecycle.
- **Boundaries:** Buyer cancellation and chat/contact messaging are not implemented. Rejected/Completed orders have no seller action buttons.
- **Sources:** `routes/orders.js`, `models/Order.js`, `public/my-orders.html`, `public/js/my-orders.js`, `public/incoming-orders.html`, `public/js/incoming-orders.js`.

### 11. Admin dashboard and management

- **What / who:** Admins have a dashboard and pages for users, products, orders, and categories.
- **How:** Admin APIs report counts; search/list users and products; block/unblock/delete non-admin users; delete products; manage categories; and list all orders. Deleting a user is refused if the user has an accepted order; the transactional deletion removes their products, rejects their pending orders, and deletes the user. Admin product deletion rejects pending orders but preserves order records. Accepted orders with blocked sellers can be resolved as `Completed` or `Rejected`.
- **Why it matters:** Provides operational moderation and repairs a specific stuck-order case.
- **Boundaries:** Admins cannot block/delete themselves or other admins. Admin APIs are protected on the server; HTML pages alone are not authorization.
- **Sources:** `routes/admin.js`, `middleware/admin.js`, `public/admin/`, `public/admin/js/`.

### 12. AI description generator

- **What / who:** Any authenticated user, including an admin, can ask Gemini for a draft while creating/editing a listing.
- **How:** `POST /api/ai/description` validates a title and optional category, condition, and price, then calls the configured Gemini model. The system instruction asks for an honest 2–3 sentence draft using provided facts only. The generated text returns to an editable description field; the user decides whether to publish it. Timeout/provider/configuration failures return an AI-unavailable response so the seller can write manually.
- **Why it matters:** Reduces the effort of writing a concise listing description.
- **Boundaries:** Requires backend Gemini configuration for AI output; generation is not guaranteed. The feature does not publish automatically and does not verify claims in user-provided product data.
- **Sources:** `routes/ai.js`, `utils/gemini.js`, `public/js/add-product.js`.

### 13. AI shopping assistant

- **What / who:** Public visitors and users can ask the chat widget for matching listings in English, Roman Urdu, or a mixture.
- **How:** The widget sends up to 300 characters to `POST /api/ai/assistant`. Gemini extracts a known category, short keyword, and optional maximum price. The server validates these values and searches real available products, excluding blocked sellers; at most eight product cards are returned. If Gemini fails or no useful filters/results are produced, a keyword fallback searches the original message. The response is composed by the application; the model does not provide inventory records.
- **Why it matters:** Lets a buyer express a request conversationally rather than manually setting each filter.
- **Boundary:** It is search/filter assistance, not general conversation, ranking personalization, or an AI recommendation system.
- **Sources:** `routes/ai.js`, `utils/gemini.js`, `public/js/chatbot.js`, `public/js/layout.js`.

## Core workflows

### Register and sign in

1. Visitor submits name, email, password, phone, and department.
2. Server checks types, required values, lengths, email shape, and phone digits.
3. Server bcrypt-hashes the password and creates a default, unblocked `user`; duplicate email is rejected.
4. Login checks the password and block status, then issues a signed JWT.
5. Browser keeps the token and minimal user identity in local storage and sends the token in an Authorization bearer header for protected API calls.
6. Each protected request verifies the token and reloads the account from MongoDB.

### Create a listing

1. Signed-in `user` opens Sell and supplies title, price, category, condition, optional description and optional image.
2. Server rejects admins, stores a permitted image upload if present, validates fields and confirms the category exists.
3. Server sets seller from the authenticated user and status to `available`.
4. A database validation failure triggers cleanup of the newly uploaded file; a successful listing is returned with safe seller details.

### Browse, cart, and submit an order

1. Visitor searches or filters listings; server limits results to available products and non-blocked sellers.
2. User adds product IDs to their own browser-local cart.
3. Cart and checkout reload each product's current state and price from the API.
4. Checkout sends product IDs only. Server refuses malformed/duplicate IDs, own listings, sold items, unavailable sellers, and duplicate pending orders.
5. Each eligible item creates its own `Pending` order with price/title/name snapshots copied from current server records.
6. Successful item IDs are removed from the browser cart; failed IDs remain.

### Seller accepts or rejects

1. Seller views incoming orders scoped to their account.
2. Seller may reject a pending order, or accept it.
3. Accept uses a MongoDB transaction: re-check buyer availability, claim the pending order, claim the available product by changing it to sold, then reject other pending orders for that product.
4. An accepted order can later become completed. Contact phone is disclosed only in accepted/completed order views.

### Admin resolves a stuck order

1. Admin filters the order list to “Needs admin action.”
2. The API identifies accepted orders whose seller is blocked.
3. Admin chooses Completed or Rejected; the server rechecks the stuck-order condition inside a transaction and sets `resolvedByAdmin`.
4. Rejecting makes an existing sold product available again, but the blocked seller's product remains hidden from public search.

### AI request paths

- **Description:** form fields → authenticated/rate-limited endpoint → validation → Gemini → editable draft returned to listing form.
- **Assistant:** browser widget → public/rate-limited endpoint → Gemini filter extraction → field-by-field server validation → MongoDB query of actual listings → real product cards or local keyword fallback.

## Workflow diagram: order lifecycle

```mermaid
stateDiagram-v2
    [*] --> Pending: buyer submits product ID
    Pending --> Accepted: seller accepts / product claimed
    Pending --> Rejected: seller rejects or competing order loses
    Accepted --> Completed: seller completes pickup
    Accepted --> Completed: admin resolves blocked-seller order
    Accepted --> Rejected: admin resolves blocked-seller order
    Rejected --> [*]
    Completed --> [*]
```

Sources: `routes/auth.js`, `routes/products.js`, `routes/orders.js`, `routes/admin.js`, and their corresponding browser scripts.
