# CampusKart — Cleanup Audit Report

No files or folders have been deleted. This report is a pre-cleanup inventory only.

## Definite required files

| Exact path | Purpose and reference |
|---|---|
| `server.js` | Application entry point; package `main` and `npm start`. |
| `package.json`, `package-lock.json` | Dependency and script manifest. |
| `.env.example` | Safe environment-variable template; no secrets. |
| `.env` | Real local configuration/secrets. Never delete or publish. |
| `config/` | MongoDB connection configuration. |
| `models/` | User, Product, Category, and Order schemas. |
| `routes/` | HTTP API implementation. |
| `middleware/` | Auth, admin, upload, rate-limit, and error handling. |
| `utils/` | Transactions, validators, Gemini helpers, file handling, and shared errors. |
| `public/` | Every browser page, CSS, JavaScript, placeholder, demo assets, and upload destination. |
| `scripts/seed.js` | Demodata/admin/category seed command. |
| `scripts/check-js.js` | JavaScript syntax verification command added during this audit. |
| `tests/category-icons.test.js` | Available automated regression test. |
| `public/demo/` | Seeded demo product images referenced by `scripts/seed.js`. |
| `public/demo/.gitkeep`, `public/uploads/.gitkeep` | Preserve tracked empty demo/upload directories. |
| `public/img/placeholder.png` | Referenced by product UI/API defaults and image fallback code. |
| `README.md` | Installation and operating documentation. |
| `.gitignore` | Prevents `.env`, `node_modules`, runtime uploads, and selected local/spec artifacts from tracking. |

## Potentially unnecessary files

| Exact path | Why potentially unnecessary | Referenced? | Removal impact | Recommendation |
|---|---|---|---|---|
| `CampusKart_Project_Guide.md` | Detailed project guide; not imported by runtime code. | No runtime reference found; it is documentation. | Removing it would not affect the app, but it may be useful for viva/university submission. | Keep for now, or archive intentionally. |
| `spec-backup-current/design updated.md` | Likely a backup copy of a design specification. | No runtime reference; not imported. | No runtime effect likely, but content differs from root `design updated.md`. | Investigate — do not delete. |
| `spec-backup-current/tasks updated.md` | Likely a backup copy of an implementation task document. | No runtime reference. | No runtime effect likely, but content differs from root `tasks updated.md`. | Investigate — do not delete. |
| `spec-backup-current/requirements updated.md` | The SHA-256 hash matched the root `requirements updated.md` exactly during inspection. | No runtime reference. | Its removal would remove only a duplicate backup copy. | Safe cleanup candidate only after explicit confirmation. |
| `spec-backup-current/` | Dedicated backup folder. | No runtime reference. | Folder-level removal could discard historical specification copies. | Investigate and confirm folder purpose before removal. |
| `node_modules/` | Generated dependency installation. It is ignored and can be recreated with `npm install`/`npm ci`. | Runtime process resolves dependencies from it today. | Deleting and not reinstalling would stop `npm start`, `npm run dev`, and tests. | Keep on this local working machine; recommend clean reinstall only if dependency corruption is suspected. |

## Safe cleanup candidates — only after explicit approval

1. `spec-backup-current/requirements updated.md`
   - Exact duplicate of the root requirements document.
   - No runtime reference found.
   - This is the only candidate I identified as a precise duplicate.

No duplicate application source file was found. No unused public HTML page or frontend script was found; the HTML pages load their matching scripts, and shared scripts such as `ui.js`, `auth.js`, `cart.js`, `layout.js`, `api.js`, `category-icons.js`, and `chatbot.js` have confirmed page references.

## Files that must not be removed without further investigation

- `.env` — real local secrets and database configuration.
- `package-lock.json` — reproducible dependency versions.
- `public/uploads/` and `.gitkeep` — runtime upload destination and folder preservation.
- `public/demo/` — seed script image references.
- MongoDB models, routes, middleware, or utility files — these are runtime components.
- `CampusKart_Project_Guide.md`, `design updated.md`, `requirements updated.md`, `tasks updated.md` — project history and university documentation.
- `spec-backup-current/design updated.md` and `spec-backup-current/tasks updated.md` — backup versions differ from the root files.
- `CampusKart_Presentation_Research/` — requested presentation research deliverable.

## Dependency audit status

Before remediation, `npm audit --omit=dev` found two runtime/transitive critical findings in the Mongoose 8/MongoDB 6.20 dependency chain. Mongoose 8.24.x remains on the MongoDB 6.20 line, while the fixed MongoDB 6 line begins at 6.22. Rather than add an unsupported driver override, Mongoose was upgraded to 9.13.4, which uses MongoDB driver 7.9 and supports Node 20.19+.

Before remediation, the full audit found two moderate findings through Nodemon/Minimatch. Nodemon was moved from 3.1.14 to 3.1.11, whose Minimatch dependency is not in the vulnerable range.

Final `npm audit` and `npm audit --omit=dev` both report zero vulnerabilities.

## Approval and removal status

- **Approved for removal:** `spec-backup-current/requirements updated.md`
- **Actually removed:** `spec-backup-current/requirements updated.md`
- **Reason:** It was a byte-for-byte exact duplicate of root `requirements updated.md`.
- **Other removals:** None.

## UI and documentation consistency

The cleanup pass added:

- `npm test` for the category icon suite.
- `npm run check:js` for project JavaScript syntax.
- Node 20.19+ engine declaration.
- `maxlength` values matching server limits for title, description, name, phone, department, and category fields.
- Mongoose 9.13.4 and transaction revision counters for Product/Category write serialization.

## Final verification

- `npm test`: 1,758 category-icon checks passed.
- `npm run check:js`: 52 JavaScript files checked, 0 syntax failures.
- `npm audit`: zero vulnerabilities.
- `npm audit --omit=dev`: zero vulnerabilities.
- Isolated MongoDB integration: ping, actual schemas, revision writes, rollback, successful transaction, temporary-record cleanup, and Express health/static startup passed.

These changes do not remove or replace application functionality.
