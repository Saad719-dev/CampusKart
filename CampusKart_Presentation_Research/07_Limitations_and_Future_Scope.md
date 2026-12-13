# CampusKart — Limitations and Future Scope

## Verified current limitations

### Storage, infrastructure, and consistency

- **Local image storage:** Multer writes to `public/uploads/` on the application server's local disk. There is no configured cloud/object-storage adapter. Ephemeral hosting may lose uploads on restart/redeployment.
- **In-memory rate-limit state:** `express-rate-limit` counters are process-local and reset on restart; they are not coordinated among multiple server instances.
- **Replica-set requirement:** Order acceptance and several delete/resolve workflows use transactions. A standalone MongoDB deployment cannot run those paths; use a MongoDB replica set.
- **Category relationship:** Product documents store category names as strings, not Category references. Admin routes prevent rename/delete while in use, but their “check then write” sequence has a documented race if a product is created at the same time.
- **Partial multi-product checkout:** One cart request creates independent Order documents sequentially, not one transaction across the entire cart. Some products can succeed while others fail; the frontend removes only successful product IDs.
- **Browser-local cart:** Cart IDs are stored in localStorage. It is not synchronized to the backend or shared across devices/browsers and can be lost when browser storage is cleared.
- **One-item listing model:** Product has no quantity field. Each listing represents one product/item.
- **No live database statistics in this report:** No database was queried; current production/demo counts are unknown.

### Product and account capabilities

- No online payment processing, payment state, refund handling, or payment gateway; checkout only displays the cash/pay-at-campus-pickup plan.
- No delivery/shipping tracking, pickup scheduler, or buyer-side order cancellation.
- No buyer/seller messaging, reviews, ratings, wishlist, personalized recommendations, complaints/reports, or notifications.
- No password reset, email verification, MFA, or campus-domain identity validation. Phone and department are form fields, not independent identity proof.
- Client logout removes local token data but does not revoke a previously issued JWT on the server; its lifetime is bounded by token expiry unless the account is blocked/deleted.

### AI and image constraints

- Both AI functions depend on a configured Google Gemini API/model and provider availability/quota. The description endpoint falls back to manual writing; the assistant falls back to keyword search.
- The assistant returns real database matches (maximum eight) but is not a general conversational service or recommendation engine.
- Upload validation checks extension/MIME agreement, size, and count but this package does not claim content scanning or magic-byte verification.

### Verification limitations

- Only a category-icon regression test is present and was run. There is no repository test suite verifying backend routes, transactions, database integration, responsive UI behavior, or browser compatibility.
- The local app did not respond for this research; no browser screenshots or manual end-to-end run could be verified.

## Proposed future work — not implemented

1. Replace local disk upload storage with durable object storage, add image content validation/scanning, and define retention/backups.
2. Use a shared rate-limit store (for example Redis) for multi-instance deployments.
3. Add backend/API integration tests against an isolated replica-set test database, including concurrent order acceptance and rollback cases.
4. Add browser end-to-end tests for signup, listing, cart, checkout, seller workflow, admin operations, keyboard access, and mobile breakpoints.
5. Decide whether category references should become stable IDs; if so, migrate existing product category names carefully and handle category rename semantics.
6. Add an idempotency strategy for checkout retries and consider atomic handling where the business requirement is “all cart items or none.”
7. Add secure password reset and verified institutional email if the intended classroom deployment requires them.
8. Add buyer cancellation rules and a clear process for refunds/disputes only if payments are introduced.
9. Integrate a payment provider only with a documented security, webhook, and transaction design; the current app has no online payment workflow.
10. Add optional ratings/reviews, notifications, and in-app messaging after defining moderation and privacy policies.
11. Add an explicit server-side token revocation/session strategy if immediate logout invalidation is required.
12. Add a privacy-preserving demo dataset and documented browser-based presentation setup.

These are recommendations, not claims about existing code.

Sources: `README.md`, `routes/orders.js`, `routes/admin.js`, `routes/products.js`, `utils/transaction.js`, `middleware/rateLimit.js`, `middleware/upload.js`, `public/js/cart.js`, `tests/category-icons.test.js`.
