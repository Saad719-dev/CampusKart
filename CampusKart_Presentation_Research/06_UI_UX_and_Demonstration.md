# CampusKart — UI/UX and Demonstration

## Visual identity and shared interface

The source uses Bootstrap 5.3.3 with a project stylesheet at `public/css/style.css`. The custom design centers on purple/indigo and lavender surfaces with teal accents, card borders/shadows, condition and order-status badges, and consistent image presentation. The style sheet contains responsive breakpoints (including small-screen max-width rules and larger 576/768/992/1200 px rules); product filters use a Bootstrap offcanvas pattern on narrow screens.

Shared browser scripts create the role-aware navbar, footer, skip-to-main-content link, cart badge, toast messages, loading/empty/error states, and a floating assistant. The navbar differs for visitors, users, and admins. Accessible labels, `aria-live` updates, keyboard focus handling, reduced-motion handling, and safe text rendering are present in relevant scripts.

The README describes a 320–1440 px redesign, but this research run did not validate those widths in an actual browser. Responsive implementation is visible in the HTML/CSS; do not present responsive testing as a verified result.

## Main screens

### Homepage — `/` or `/index.html`

- Hero heading and campus-marketplace introduction, search box, “Shop by category” tiles, and “Latest products.”
- Categories and latest products load independently from public APIs.
- Category icons derive from category names using `public/js/category-icons.js`.
- Suggested screenshot: full desktop homepage showing hero, tiles, and latest cards; optionally a separate narrow viewport to show responsive wrapping (only if captured later).

### Product browsing — `/products.html`

- Search, dynamic category selection, condition, min/max price, sort order, result count, product grid, and pagination.
- On small screens the filter controls use an offcanvas panel.
- Suggested screenshot: search/filter controls and several listing cards, with a chosen category/price filter visible.

### Product detail — `/product.html?id=…`

- Product image, condition/category/status, title, price, posted date, description, seller name and department, plus role-appropriate action.
- Public detail does not expose seller phone or email.
- Suggested screenshot: one demo product detail with image, price, condition, description, seller department and action.

### Buyer cart and checkout — `/cart.html`, `/checkout.html`

- Cart rows show current product data and distinguish available, sold, unavailable, own listing, and temporary load error.
- Summary counts only orderable products; checkout shows the cash-on-pickup notice and a refreshed review before confirmation.
- Suggested screenshot: populated cart summary plus the checkout payment notice. Do not imply payment is processed online.

### Buyer orders — `/my-orders.html`

- Paginated buyer order history with status and historical snapshot title/price. Counterparty phone appears only when the server includes it for Accepted/Completed orders.
- Suggested screenshot: a completed or accepted order with status. Use safe demo data and hide personal contact details in any public presentation.

### Seller dashboard/workspace — `/my-listings.html`, `/incoming-orders.html`, `/add-product.html`

- “My Listings” is the seller's listing management page. Incoming Orders shows Pending/Accepted/Rejected/Completed statuses with seller actions according to state.
- Add/Edit Product includes fields, local image preview, optional photo and Generate description action.
- There is no single separate seller dashboard page; these task-specific pages comprise the seller workflow.
- Suggested screenshots: listing form with optional image and AI-draft button; incoming order showing available seller actions.

### Admin — `/admin/dashboard.html` and related pages

- Statistics page shows account/category/product/order counts.
- Users page supports search, block/unblock, delete; Products page supports filtering/search and moderation delete; Orders page includes Needs admin action filter and stuck-order resolution; Categories page manages category names and shows dynamic icons/live preview.
- Suggested screenshots: dashboard statistic cards, the order “Needs admin action” state, and category management with icon preview.

## Suggested 10–15 minute live demonstration

Keep the demo to a single coherent transaction and avoid admin destructive actions on any non-demo database.

1. **Start on home (30 seconds):** show the campus-centered hero and dynamic category tiles.
2. **Browse (45 seconds):** search for a demo item, apply a condition/category/price filter, and open a product card.
3. **Seller listing (60 seconds):** show the product form and optional AI description generation; explain the output remains editable. Avoid publishing if that would modify an actual shared database.
4. **Buyer order (90 seconds):** add a demo product, show the cart's live availability/total, and point out cash on pickup. If using a seeded local demo, submit one request only when the database is explicitly a disposable classroom/demo instance.
5. **Seller response (75 seconds):** open Incoming Orders and accept or reject a pending demo order; explain acceptance sells the product and competing pending requests are rejected atomically.
6. **Buyer history (45 seconds):** show My Orders and the status change.
7. **Admin oversight (60–90 seconds):** show dashboard and categories or an already-existing blocked-seller stuck-order example; do not block/delete real accounts during the presentation.
8. **Close (30 seconds):** mention the AI assistant and the key limits: local cart/images, no online payment.

The server did not respond at `localhost:5000` during this research run. Therefore, these are recommendations for a future demonstration, not captured screenshots or a verified live run.

## Screenshot status

Static browser review was performed by serving `public/` on a local temporary HTTP server. It verified no horizontal overflow at 1440 px, 768 px, 375 px, and 320 px. No genuine database-backed screenshots were created; API-backed category/product states were unavailable because the Express server and database records were not used for screenshot capture. There is consequently no screenshots folder or screenshot index in this package.

Sources: `public/index.html`, `products.html`, `product.html`, `cart.html`, `checkout.html`, `my-listings.html`, `incoming-orders.html`, `my-orders.html`, `add-product.html`, `admin/*.html`, `public/css/style.css`, `public/js/layout.js`, `public/js/ui.js`.
