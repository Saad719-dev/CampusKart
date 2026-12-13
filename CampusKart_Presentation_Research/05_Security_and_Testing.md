# CampusKart — Security and Testing

## Implemented security and validation

### Passwords and authentication

- Passwords are hashed with `bcryptjs` using 10 salt rounds before storage. The User schema marks the password field `select: false`; API user responses never include it.
- Signup requires at least eight characters. Login uses a generic invalid-credentials message for missing account/wrong password and compares an unknown email against a dummy bcrypt hash.
- JWTs are signed with `JWT_SECRET`, contain the user ID, and expire after `JWT_EXPIRES_IN` or the default `7d`. Verification explicitly allows HS256.
- Tokens are sent as `Authorization: Bearer …`, not as a cookie. Browser storage uses localStorage. Logout removes client-side session data; it does not revoke a token server-side.
- Authentication middleware loads the current user from MongoDB on every protected request. Deleted users and blocked users are rejected; role and block state are not trusted from browser-supplied values.

### Authorization, role checks, and ownership

- Admin routes use `auth` followed by `admin`; the server checks the current database role.
- Product create/edit/mark-sold routes restrict users to permitted actions; owner checks compare product seller to authenticated user.
- Order reads are scoped using the authenticated buyer/seller ID. Only the seller on an order can change its status.
- Admin restrictions prevent self-deletion/self-blocking and operations against another admin. Admins cannot create listings or place orders.
- API pages may be statically served, but server APIs enforce authorization; a client-side redirect alone is not protection.

### Input validation and data exposure

- Request bodies are validated server-side for expected types, lengths, enums, IDs, numeric price ranges, and category existence. Extra fields such as role, seller, status, or image path are ignored where the route builds its own data.
- Search terms are escaped before regular expressions are built. Pagination uses bounded limits (default 12, maximum 50).
- Public listing/product response shapes omit sensitive user fields. Seller phone/email are not included on public product detail. Buyer/seller phone is returned only for counterparties on Accepted or Completed orders; admin order listing omits phone.
- Frontend display code generally uses `textContent` and escaped product-card HTML. Image paths are allow-listed before use in image elements.
- Central error handling does not return stack traces or raw internal errors. Unexpected server errors are logged without request body, headers, or query string.

### Headers, rate limits, uploads, and transactions

- Helmet is enabled, with a configured Content Security Policy. Scripts are restricted to self and the Bootstrap CDN; inline event handlers are not used. Inline styles are permitted in the style policy.
- CORS is configured with `origin: false` because pages and API are intended to be same-origin.
- JSON request bodies are capped at 10 KB. Multer accepts one JPG/PNG/WEBP image up to 2 MiB with extension/MIME agreement and a generated filename.
- Upload cleanup accepts only generated `/uploads/<32-hex>.(jpg|png|webp)` paths. Disk cleanup occurs after database commits where applicable.
- Rate limiters are per IP: global API 300 per 15 minutes; login/signup combined 10 per 15 minutes; AI description 10 per 10 minutes; assistant 20 per 10 minutes. Counters use process memory and reset on process restart.
- Multi-document order/product/user changes use MongoDB transactions. The target database must support replica-set transactions.

### Security claims not made

The source does not implement email verification, MFA, password reset, server-side token revocation, persistent/shared rate-limit storage, a cloud image scanner, or an online payment security flow. A localStorage bearer-token design is used; do not describe it as cookie-based authentication. Extension/MIME checks do not prove file contents are a valid image. These are scope observations, not a full penetration test or security certification.

## Testing and verification

### Automated test actually present and run

The repository contains one tracked test file: `tests/category-icons.test.js`. It is a plain Node regression suite for `public/js/category-icons.js`; no external test framework is used.

It checks known category-name mappings, normalization variants, plural handling, hostile inputs, SVG markup safety, icon registry consistency, rule consistency, and a small performance loop. The test script reports 142 icons/rules, 2,029 terms, 411 named cases, and 3,000 resolver inputs.

**Verification performed for this research package:** `node tests\category-icons.test.js` completed successfully: **1,758 checks passed, 0 failed**; the resolver loop reported **42 ms** in this run. This timing is machine/run-specific, not a general benchmark.

### Automated coverage not found

- `package.json` has no `test` script; the documented direct Node command is the available suite.
- No tracked backend/API integration test suite, route unit tests, authentication tests, database workflow tests, or test reports were found in the repository file inventory.
- No browser automation, responsive viewport test, or cross-browser test was found.
- No database-backed test execution was performed for this report.

### Manual testing

The README describes an application demo flow, but that is a suggested walkthrough, not evidence that it was performed. No manual browser test results are documented here.

### Mocked testing

The category icon tests execute the actual resolver under Node and do not require a browser or database. They are not mocked API/backend tests. No mock-based test suite or mock test result was identified.

### Current-run environment verification

- A local request to `http://localhost:5000/api/health` timed out; the application was not available for screenshots or browser inspection.
- The server was not started because its startup requires database configuration and connection; no database read or write was attempted.
- No users, products, orders, or category counts can be reported from the live database.

Sources: `tests/category-icons.test.js`, `package.json`, `README.md`, `server.js`, route/model code.
