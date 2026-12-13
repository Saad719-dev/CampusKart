# CampusKart — Project Overview

## Presentation details

| Item | Information |
|---|---|
| Project | CampusKart |
| Subtitle | A Student Marketplace Web Application |
| Student | Saad Saleem |
| Registration No. | 004349/BSSE/F24 |
| Submitted to | Sir Sanaullah Shahbaz |
| Course | Webframeworks |
| Purpose | University Classroom Project Presentation |
| Language | English |
| Target duration | 10–15 minutes |

## What CampusKart is

CampusKart is a web marketplace in which a student can act as both a buyer and a seller. Students can publish one-off listings for new or used items, browse and search listings, keep product IDs in a personal browser cart, and submit pay-at-pickup order requests. Sellers manage their own listings and incoming orders. Administrators manage users, products, categories, and exceptional orders.

The application has a conventional two-part runtime, but not a separately built frontend: Express serves both static HTML/CSS/JavaScript pages and the JSON API. Mongoose connects the API to MongoDB. Google Gemini is an optional backend integration for listing-description drafts and product-search filter extraction.

## Problem statement

Students may need an affordable textbook, stationery, electronics, sports equipment, accessories, or hostel item, while other students have items they no longer need. A general marketplace may not make these nearby student listings easy to discover or manage. The project addresses that use case with campus-oriented categories, condition and price information, seller identity, and a simple local pickup order flow.

This is the project's documented product rationale, based on the implemented use case and README. The source does not provide a measured needs survey, user study, or evidence that the system is deployed across a real campus.

### Problems the application aims to reduce

- Finding student-relevant items among less relevant general listings.
- Making it straightforward for a student to publish a listing with condition, price, category, description, and optional photo.
- Coordinating a simple buyer-to-seller request without requiring a payment gateway or shipping system.
- Managing listing and order states consistently, including the case where two buyers request one item.

## Objectives

1. Provide a browsable, searchable student marketplace.
2. Let a signed-in student create, edit, sell, and remove their own listings.
3. Offer a cart and pay-at-pickup order request flow.
4. Give buyers and sellers separate views of their orders and relevant actions.
5. Give administrators oversight tools for users, listings, categories, statistics, and stuck orders.
6. Add optional AI assistance for drafting descriptions and translating natural-language shopping requests into marketplace filters.
7. Enforce server-side validation, authentication, authorization, and ownership checks rather than relying only on browser UI.

## Target users and roles

- **Visitor:** Can view the home page and product listings, search/filter, open product detail pages, and use the public AI shopping assistant. Must sign up or log in for protected activities.
- **User (student):** One `user` account can buy and sell; there is no distinct buyer role and seller role in the database. A user can manage their own profile and listings, use a browser-local cart, place orders, view their own buyer orders and incoming seller orders, and act on their own incoming orders.
- **Admin:** A separate `admin` role can access administration pages and APIs, manage users/products/categories, inspect orders, and resolve stuck orders. The application intentionally prevents admins from creating listings or placing orders. The seed script defines how an initial admin can be configured; whether an admin or any seeded data exists in the configured database was not checked.

There is no verified campus email domain requirement, institutional identity verification, or campus boundary enforcement. A student-marketplace audience is the intended use, not a validated user population.

## Scope and boundaries

### Implemented scope

- Student account signup/login and limited profile editing.
- Public marketplace discovery, product details, optional local image upload, and per-account cart.
- One product per listing; each order represents one product.
- Order states `Pending`, `Accepted`, `Rejected`, and `Completed`.
- Cash/pay-at-pickup notice and workflow; no online charge.
- Admin functions and two optional Gemini-assisted capabilities.

### Not implemented

The repository documentation and code do not implement online payments, delivery tracking, buyer-side cancellation, wishlist, ratings/reviews, recommendations, notifications, user-to-user messaging, reporting/complaints, password reset, or a native mobile app. The shopping assistant is a listing search helper, not an unrestricted conversational agent.

## Project evidence

Primary references: `README.md`; `server.js`; `routes/`; `models/`; `public/`; `scripts/seed.js`. The source files are more authoritative than descriptive claims in documentation.
