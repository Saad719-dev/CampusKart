# CampusKart — Technical Architecture

## Verified technology stack

| Layer | Technology | Evidence and purpose |
|---|---|---|
| Runtime | Node.js, CommonJS JavaScript | `server.js`, `package.json`; project package version is 1.0.0. `package.json` requires Node 20.19.0 or newer. Current inspection environment reports Node v24.21.0. |
| HTTP/application | Express 4.22.3 | Static-file serving, JSON API routes, and middleware in one server. |
| Database | MongoDB via Mongoose 9.13.4 | Schemas, validation, indexes, queries, and transactions. Project documentation requires a replica-set deployment (such as Atlas) for transaction paths. |
| Browser frontend | HTML5, CSS, plain browser JavaScript | `public/`; no React/Vue/Angular, TypeScript, bundler, or separate frontend build step appears in the package scripts. |
| CSS framework | Bootstrap 5.3.3 CDN | Linked in HTML templates; `public/css/style.css` adds the project theme and layout. |
| Authentication | `jsonwebtoken` 9.0.3, `bcryptjs` 2.4.3 | Bearer JWT and bcrypt hashes. |
| Image uploads | Multer 2.5.0 | One optional image, local `public/uploads` destination. |
| Security middleware | Helmet 8.3.0, CORS 2.8.6, `express-rate-limit` 7.5.1 | Response headers/CSP, same-origin configuration, in-memory IP-based request limits. |
| Configuration | `dotenv` 16.6.1 | Loads environment configuration in `server.js`. |
| Generative AI | `@google/genai` 1.52.0 | Google Gemini client used in `utils/gemini.js`. Exact model is selected by environment configuration; no model value is repeated here. |
| Dev utility | nodemon 3.1.11 | `npm run dev`. |
| Automated test | Node.js built-in runtime only | `node tests/category-icons.test.js`; no test framework dependency and no `npm test` script. |

Project documentation also mentions VS Code, Git/GitHub, and Postman as development/API-testing tools. They are not runtime dependencies, and their use in an actual test run is not verified by the source.

Versions above were read from `package-lock.json`; Bootstrap was verified in page HTML. No database or `.env` values were read.

## Overall architecture

CampusKart is a same-origin, single-server web application. Express serves static pages and `/api/*`; browser JavaScript calls JSON endpoints, normally through `public/js/api.js`. Server routes use Mongoose models. Uploaded images are written to the same host's public directory. AI calls originate on the backend, so the Gemini key is not sent to browser code.

```mermaid
flowchart LR
    B[Browser: HTML, CSS, JavaScript] -->|same-origin pages and assets| E[Express server]
    B -->|JSON API; Bearer token where protected| E
    E --> H[Helmet, CORS, rate limits, parsers]
    H --> R[Auth, category, product, order, admin, AI routes]
    R --> M[Mongoose models and queries]
    M --> DB[(MongoDB replica-set deployment)]
    R -->|optional prompt / filter extraction| G[Google Gemini API]
    R -->|Multer image write| D[public/uploads on server disk]
    B -->|static image GET| E
    B -.->|JWT, minimal user, cart IDs| LS[(Browser localStorage)]
```

## Frontend-to-backend communication

- `server.js` serves the `public` directory and mounts health/auth/category/product/order/admin/AI routers at `/api`.
- The shared `api.js` accepts only same-site paths, serializes plain objects as JSON, uses `FormData` for product image forms, adds the stored token to protected calls, parses JSON responses, and exposes structured API errors.
- The browser stores JWT/session identity in local storage; the cart is separately stored by account key. No server cart endpoint exists.
- `express.json` has a 10 KB request-body limit. Product upload requests use multipart form handling in Multer.
- The server uses `cors({ origin: false })`; the intended UI and API are same-origin.

## Authentication and authorization flow

```mermaid
sequenceDiagram
    actor Student
    participant Browser
    participant API as Express API
    participant DB as MongoDB
    Student->>Browser: Submit signup/login form
    Browser->>API: POST /api/auth/signup or /login
    API->>DB: Validate/create or load user
    API-->>Browser: JWT + allowed profile fields
    Browser->>Browser: Store token and minimal identity
    Browser->>API: Protected request + Authorization: Bearer token
    API->>API: Verify JWT signature/expiry (HS256)
    API->>DB: Reload current user and block/role state
    API->>API: Apply route authorization and ownership checks
    API->>DB: Perform requested operation
    API-->>Browser: JSON response
```

The token's payload contains the user ID; middleware loads role and block state from the database on every protected request. This means block changes and role changes affect existing tokens. Admin router applies `auth` then `admin`.

## Database communication and consistency

- Models live in `models/`; there are four collections by the normal Mongoose model-to-collection naming convention: `users`, `products`, `categories`, and `orders`.
- Fields with `timestamps: true` receive `createdAt` and `updatedAt`.
- Operations that change multiple related documents use `utils/transaction.js`, which delegates to `mongoose.connection.transaction`. MongoDB must support transactions (replica set); a standalone MongoDB instance is insufficient.
- Order acceptance atomically claims an order and product and rejects competing pending orders.
- Some deletion operations are also transactional. Disk-file cleanup happens after commit because a MongoDB rollback cannot restore a deleted file.
- Product category is a string name, not a database reference. The API checks that a category exists during product create/edit.

## Image upload and retrieval

1. Browser sends a multipart request with optional `image`.
2. Authentication/ownership checks run before file processing where required.
3. Multer permits one JPG/JPEG, PNG, or WEBP upload up to 2 MiB and generates a random 32-hex filename with a normalized extension.
4. The resulting `/uploads/<generated-name>` path is saved on the Product record.
5. Express static serving returns the file at that URL.
6. If a database write fails, newly staged uploads are cleaned up. Old images are deleted after successful replacement/deletion; the file helper only deletes generated upload paths.

Images use local disk storage, not a dedicated object-storage service. Seeded demo images use `/demo/` and are distinct from uploads.

## AI integration flow

```mermaid
flowchart TD
    A[Listing form] -->|title, optional category, condition, price| D[Authenticated description route]
    D --> V[Validate fields and rate limit]
    V --> G[Gemini generates constrained draft]
    G -->|text returned for user review| F[Editable description field]
    F --> P[User submits listing separately]

    U[Visitor chat message] -->|1-300 characters| S[Public assistant route]
    S --> I[Gemini extracts category, keyword, maxPrice]
    I --> C[Validate against category names and allowed types]
    C --> Q[Query available products, exclude blocked sellers]
    Q --> R[Return matching real product cards, up to 8]
    I -. failure or no useful match .-> FB[Keyword fallback search]
    FB --> R
```

The description endpoint fails with a controlled 502 when AI is unavailable. The assistant is designed to fall back to keyword matching instead. Both use server-side configuration, a 10-second provider timeout, and response caps.

## API route map

All paths below are under `/api`; protected calls use bearer JWT authentication.

| Method | Path | Access / role |
|---|---|---|
| GET | `/health` | Public |
| POST | `/auth/signup` | Public |
| POST | `/auth/login` | Public |
| GET, PUT | `/auth/me` | Authenticated account |
| GET | `/categories` | Public |
| GET | `/products` | Public listings |
| GET | `/products/:id` | Public detail |
| GET | `/products/mine` | Authenticated account's listings |
| POST | `/products` | Authenticated non-admin |
| PUT | `/products/:id` | Owner, non-admin, product available |
| PUT | `/products/:id/sold` | Owner, non-admin |
| DELETE | `/products/:id` | Owner or admin |
| POST | `/orders` | Authenticated non-admin |
| GET | `/orders/mine`, `/orders/incoming` | Authenticated account |
| PUT | `/orders/:id/status` | Seller of that order |
| POST | `/ai/description` | Authenticated account |
| POST | `/ai/assistant` | Public |
| GET | `/admin/stats`, `/admin/users`, `/admin/products`, `/admin/orders`, `/admin/categories` | Admin |
| PUT | `/admin/users/:id/block` | Admin |
| DELETE | `/admin/users/:id` | Admin |
| PUT | `/admin/orders/:id/resolve` | Admin |
| POST | `/admin/categories` | Admin |
| PUT, DELETE | `/admin/categories/:id` | Admin |

Sources: `server.js`, `routes/`, `middleware/`, `config/db.js`, `utils/`.
