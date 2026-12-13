# CampusKart — Presentation-Ready Content Outline

**Target:** 13 slides, approximately 12 minutes 30 seconds.
**Language:** Simple English.
**Audience:** University classroom.
**Use the supplied presenter details on the opening slide.**

## Slide 1 — CampusKart: A Student Marketplace Web Application

- Student: Saad Saleem
- Registration No.: 004349/BSSE/F24
- Course: Webframeworks
- Submitted to: Sir Sanaullah Shahbaz
- University classroom project presentation

**Visual:** CampusKart title and a genuine homepage screenshot only if one is captured later.
**Speaker notes:** “Good morning. I am presenting CampusKart, a web application designed around buying and selling useful items among students.”
**Time:** 0:30

## Slide 2 — The Project Idea

- One student can buy and sell through a single account.
- Browse items such as books, electronics, stationery, accessories, and sports gear.
- Ask for an item and arrange pay-at-pickup with the seller.

**Visual:** Simple two-sided buyer/seller illustration or home-page screenshot.
**Speaker notes:** “CampusKart brings student listings into one searchable place. It handles the order request, not the physical exchange or online payment.”
**Time:** 0:45

## Slide 3 — Problem and Motivation

- Useful items may be hard to find through informal channels.
- Students need affordable items and may have reusable items to sell.
- A general marketplace may not make student-oriented categories and local pickup central.

**Visual:** Problem → CampusKart solution diagram.
**Speaker notes:** “The project addresses a practical campus use case. These points explain the design motivation; they are not results from a user survey.”
**Time:** 1:00

## Slide 4 — Objectives and Scope

- Create and manage student listings.
- Support search, category/condition/price filters, and sorting.
- Provide a cart, order history, seller responses, and admin moderation.
- Keep checkout simple: request an item and pay at campus pickup.

**Visual:** Objective checklist.
**Speaker notes:** “The scope covers the marketplace workflow. Online payments, delivery tracking, reviews, and password recovery are outside the current implementation.”
**Time:** 0:50

## Slide 5 — Users and Roles

- Visitor: browse, search, product detail, public shopping assistant.
- User: same account can buy and sell; manages own profile and listings.
- Admin: manages users, products, categories, and stuck orders.
- Server verifies identity, role, and ownership.

**Visual:** Three-role diagram.
**Speaker notes:** “The code has `user` and `admin` roles. Buyer and seller are activities of the same normal user role, not separate account types.”
**Time:** 0:50

## Slide 6 — Browse and List Products

- Dynamic category list and icons.
- Search title/description; filter by category, condition, and price.
- Sort by newest or price; browse paginated product cards.
- Listing fields include title, price, condition, category, optional description/photo.

**Visual:** Products page screenshot showing filters and real product cards; optionally add-product form.
**Speaker notes:** “Product images are optional. The server checks listing fields and sets the seller from the signed-in account.”
**Time:** 1:00

## Slide 7 — From Cart to Order

- Cart stores product IDs in the user's browser, not in MongoDB.
- Checkout refreshes prices and availability from the server.
- Server creates one pending order per accepted product.
- Payment is not processed online; the UI specifies cash on pickup.

**Visual:** `Search → Cart → Review → Pending order → Pickup` flow.
**Speaker notes:** “The cart is a convenience, not an inventory reservation. The final price and eligibility come from the server when checkout is submitted.”
**Time:** 1:00

## Slide 8 — Seller and Order Lifecycle

- Seller sees incoming requests for their own listings.
- Seller may accept or reject a pending order.
- Acceptance marks the product sold and rejects competing pending orders in a transaction.
- Seller can complete an accepted order.

**Visual:** Order state diagram with Pending, Accepted, Rejected, Completed.
**Speaker notes:** “The product is claimed when the seller accepts. The transaction helps keep the order and product state consistent if more than one buyer requested it.”
**Time:** 1:10

## Slide 9 — System Architecture

- Browser: HTML, CSS, plain JavaScript, Bootstrap.
- Express serves pages and JSON API from one Node.js server.
- Mongoose connects the API to MongoDB.
- Gemini calls happen from backend routes; images use local disk.

**Visual:** Include this simple Mermaid diagram or redraw it:

```mermaid
flowchart LR
    Browser --> Express
    Express --> Routes[API routes and middleware]
    Routes --> Mongoose --> MongoDB
    Routes --> Gemini[Google Gemini, optional]
    Routes --> Disk[Local uploaded images]
    Browser --> LocalStorage[Session and cart IDs]
```

**Speaker notes:** “This is not a separate React frontend. Express serves the interface and the API. Uploaded images are on local disk, which is a deployment limitation.”
**Time:** 1:10

## Slide 10 — Data Model

- User: identity, role, and blocked state.
- Product: item details, seller reference, availability.
- Category: managed name; products store category names as text.
- Order: buyer/seller/product references plus title, price, and name snapshots.

**Visual:** ER diagram from `04_Database_Design.md`.
**Speaker notes:** “Snapshots keep order history readable when a user changes their name or a product is removed. The product-category link is a string, not a foreign-key reference.”
**Time:** 1:00

## Slide 11 — AI Features and Administration

- Description helper drafts a short listing description for the seller to edit.
- Shopping assistant converts English/Roman Urdu requests into search filters.
- Assistant results come from actual available listings; fallback keyword search exists.
- Admin can manage users, listings, categories, statistics, and stuck orders.

**Visual:** Assistant interaction and admin dashboard screenshot if captured.
**Speaker notes:** “AI does not create inventory. It helps with text and filters. Admin resolution handles accepted orders where the seller has been blocked.”
**Time:** 1:00

## Slide 12 — Security and Verification

- Bcrypt password hashes; JWT bearer authentication.
- Server-side validation, role and ownership checks, rate limits, Helmet headers.
- Automated category-icon test run: 1,758 checks passed, 0 failed.
- No backend integration or browser automation test suite was found.

**Visual:** Security layers and a clearly labeled test-result box.
**Speaker notes:** “The test result is from the actual available test. It validates the category icon resolver, not the whole application. We should not claim a full security audit or complete end-to-end testing.”
**Time:** 1:00

## Slide 13 — Limitations, Future Work, and Conclusion

- Current limits: browser-local cart, local image files, replica-set transactions, no online payment.
- Proposed: cloud images, integration/browser tests, shared rate limits, password recovery, and payment only if required.
- CampusKart demonstrates a complete student marketplace workflow from listing to order status.

**Visual:** “Implemented now / proposed next” split panel.
**Speaker notes:** “The project provides a working marketplace flow while keeping important boundaries visible. Thank you; I am ready for questions.”
**Time:** 1:05

## Timing check

Approximate total: **12 minutes 30 seconds**, leaving a little room for transitions or one short audience question within a 10–15 minute slot.

## Suggested live demonstration

If a safe demo instance is available: show home → product search/filter → product detail → cart/checkout notice → seller incoming order → buyer history → admin dashboard. Use an isolated demo database and avoid destructive admin actions on real data. The research session did not run the app or capture screenshots.
