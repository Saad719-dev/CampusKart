# CampusKart — Database Design

## Collections and models

The application defines four Mongoose models. The names shown are the model names in source; their default MongoDB collection names are lower-case plural forms.

### User (`models/User.js`; collection `users`)

| Field | Type / rule | Notes |
|---|---|---|
| `_id` | MongoDB ObjectId | Model-generated identifier. |
| `name` | String, required, trimmed, max 60 | Not silently cast from non-string input. |
| `email` | String, required, unique, lower-case, trimmed, email-shape regex | Unique index; signup maps duplicate key to conflict. |
| `password` | String, required, `select: false` | Stores bcrypt hash, not plaintext. Login explicitly selects it. |
| `phone` | String, required, 7–15 digits | String so leading zeroes can be preserved. |
| `department` | String, required, trimmed, max 60 | Free text; no department enumeration. |
| `role` | Enum `user` / `admin`, default `user` | Public signup never accepts role as a trusted field. |
| `isBlocked` | Boolean, default `false` | Read on each protected request. |
| `createdAt`, `updatedAt` | Dates | Mongoose timestamps. |

### Product (`models/Product.js`; collection `products`)

| Field | Type / rule | Notes |
|---|---|---|
| `_id` | MongoDB ObjectId | Model-generated identifier. |
| `title` | String, required, trimmed, max 100 | |
| `description` | String, optional, trimmed, max 1000 | |
| `price` | Number, required, finite and greater than 0 | |
| `category` | String, required, trimmed | Category **name**, not Category ObjectId. Routes check the name exists. |
| `condition` | Enum `New`, `Like New`, `Used` | |
| `image` | String, default `/img/placeholder.png` | Either placeholder, seeded demo image, or generated local upload path. |
| `seller` | ObjectId ref `User`, required | Seller identity; set from authenticated user during create. |
| `status` | Enum `available` / `sold`, default `available` | |
| `listingRevision` | Number, default `0`, hidden from normal API queries | Internal counter used to serialize availability/listing changes. |
| `createdAt`, `updatedAt` | Dates | |

Indexes: text index on title/description; `{ status, category, price }`; `{ seller }`. The inspected public list currently uses escaped regular-expression matching rather than `$text`, so the existence of the text index is not evidence that it is used by this route.

### Category (`models/Category.js`; collection `categories`)

| Field | Type / rule | Notes |
|---|---|---|
| `_id` | MongoDB ObjectId | Model-generated identifier. |
| `name` | String, required, unique, trimmed, max 40 | Case-insensitive sort/checks are used in category routes; the unique schema index is exact database uniqueness. |
| `revision` | Number, default `0`, hidden from normal API queries | Internal counter used to serialize category writes against product transactions. |
| `createdAt`, `updatedAt` | Dates | |

### Order (`models/Order.js`; collection `orders`)

An Order represents one buyer request for one product. A cart with several products creates several Order documents.

| Field | Type / rule | Notes |
|---|---|---|
| `_id` | MongoDB ObjectId | Model-generated identifier. |
| `buyer` | ObjectId ref `User`, required | Buyer at order creation. |
| `seller` | ObjectId ref `User`, required | Seller at order creation. |
| `product` | ObjectId ref `Product`, required | Product reference can remain after product deletion; order history keeps snapshots. |
| `productTitle` | String, required, trimmed, max 100 | Snapshot from database at order time. |
| `price` | Number, required, finite and greater than 0 | Snapshot from database at order time. |
| `buyerName`, `sellerName` | Strings, required, trimmed, max 60 | Snapshots for readable history if user is deleted/renamed. |
| `status` | Enum `Pending`, `Accepted`, `Rejected`, `Completed`; default `Pending` | Transition rules are enforced by routes, not only the schema. |
| `resolvedByAdmin` | Boolean, default `false` | Marks an admin-resolved stuck order. |
| `createdAt`, `updatedAt` | Dates | |

Indexes: `{ buyer }`, `{ seller }`, `{ product, status }`, and a partial unique index on `{ buyer, product }` applying only while `status: 'Pending'`. This prevents a buyer from holding more than one pending request for the same product, while allowing completed/rejected history and another request after the earlier pending order is no longer pending.

## Relationships and data semantics

- One User can sell many Products (`Product.seller` references User).
- One User can be buyer or seller on many Orders (`Order.buyer` and `Order.seller` reference User).
- One Product can appear in many Orders across time or buyers (`Order.product` references Product).
- Product-to-category relation is only a category-name string; it is not a foreign key or ObjectId reference.
- Orders store both references and snapshots. Product title/price and buyer/seller names are copied from database state at order creation; order display does not depend exclusively on populating the original Product/User documents.
- There are no embedded cart or line-item documents. Cart state exists in browser local storage.
- Product image file bytes are not stored in MongoDB; only the image path is saved.

```mermaid
erDiagram
    USER ||--o{ PRODUCT : sells
    USER ||--o{ ORDER : buys
    USER ||--o{ ORDER : sells_as
    PRODUCT ||--o{ ORDER : requested_as
    CATEGORY ||..o{ PRODUCT : "name string checked by routes"

    USER {
        ObjectId _id PK
        string name
        string email UK
        string password_hash
        string phone
        string department
        enum role
        boolean isBlocked
        date createdAt
        date updatedAt
    }
    PRODUCT {
        ObjectId _id PK
        string title
        string description
        number price
        string category
        enum condition
        string image_path
        ObjectId seller FK
        enum status
        date createdAt
        date updatedAt
    }
    CATEGORY {
        ObjectId _id PK
        string name UK
        date createdAt
        date updatedAt
    }
    ORDER {
        ObjectId _id PK
        ObjectId buyer FK
        ObjectId seller FK
        ObjectId product FK
        string productTitle_snapshot
        number price_snapshot
        string buyerName_snapshot
        string sellerName_snapshot
        enum status
        boolean resolvedByAdmin
        date createdAt
        date updatedAt
    }
```

The dotted Category/Product line is conceptual only. No MongoDB foreign key enforces it; routes perform the category-name existence check. Deleted products/users may leave dangling order references, while the stored order snapshots preserve readable history.

## Important constraints and state changes

- User email is unique; passwords are excluded from normal query results by default.
- Product price must be finite and positive; a product is an individual item with no quantity field.
- Product statuses are `available` and `sold`.
- Order statuses are `Pending`, `Accepted`, `Rejected`, and `Completed`.
- Only the seller of an order can perform seller status transitions: Pending → Accepted/Rejected; Accepted → Completed.
- Acceptance claims an available product and rejects competing pending orders in a transaction.
- Deleting a product does not delete orders; pending orders for it are rejected. An owner cannot delete it while it has an accepted order; admin moderation can remove a product regardless.
- Admin user deletion is refused while the account participates in an Accepted order. Otherwise the transaction deletes their products, rejects their pending orders, deletes the user, and removes local upload files after commit.
- MongoDB transaction workflows require a replica set; this is a deployment prerequisite, not a source of current runtime database statistics.

Sources: `models/User.js`, `models/Product.js`, `models/Category.js`, `models/Order.js`, `routes/orders.js`, `routes/products.js`, `routes/admin.js`, `utils/transaction.js`.
