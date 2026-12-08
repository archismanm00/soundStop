# SoundStop — Project Handoff Skill

## 1. Project Overview

SoundStop is a full-stack, multi-vendor e-commerce marketplace developed as a class project.

The platform supports customers purchasing products, sellers managing listings and fulfilling orders, Stripe test-mode payments, and administrators monitoring and moderating the marketplace.

The purpose of this handoff is to provide context to an AI agent creating a PowerPoint presentation about the project.

## 2. Technology Stack

### Frontend
- React 19
- Vite
- JavaScript / JSX
- React Router
- Firebase Authentication

### Backend
- Node.js 22
- Express 5
- ES Modules
- PostgreSQL 17
- Firebase Admin SDK
- Stripe API (test mode)

### Infrastructure
- Docker and Docker Compose
- PostgreSQL Docker container
- Backend Docker container
- Stripe CLI Docker container
- Frontend Vite development server

## 3. System Architecture

The system has three primary layers:

1. **Frontend:** React application providing customer, seller, and administrator interfaces.
2. **Backend:** Express REST API handling authentication, authorization, business logic, payments, orders, and moderation.
3. **Database:** PostgreSQL storing users, seller profiles, products, orders, order items, payments, and fulfillment information.

Firebase Authentication handles user identity. The frontend sends authentication tokens to the backend, which verifies authenticated requests.

Stripe handles payment processing in test mode. Stripe webhooks communicate payment outcomes to the backend.

## 4. Main Features

### Customer
- Register and log in using Firebase Authentication.
- Browse marketplace products.
- Purchase products using Stripe checkout.
- View order history through My Orders.
- Track individual order fulfillment and shipping status.

### Seller
- Access the seller dashboard.
- Manage marketplace listings.
- View orders containing their products.
- Mark individual order items as shipped.
- Generate and provide tracking information to customers.

### Administrator
- Access a protected administrator dashboard.
- View marketplace statistics and system overview.
- View registered users.
- Ban and unban user accounts.
- View marketplace listings.
- Hide and restore listings.

Administrator access is restricted using an allowlist of Firebase UIDs configured through the `ADMIN_FIREBASE_UIDS` environment variable.

Backend authorization is enforced through authentication and administrator middleware. The React route itself is not the security boundary.

## 5. Important Backend API Routes

The backend uses `/api` as its API prefix.

### Authentication and Marketplace
- `/api/users`
- `/api/products`
- `/api/sellers`
- `/api/cart`
- `/api/addresses`

Refer to the actual route files for the complete endpoint list.

### Orders
- `GET /api/orders`
- `GET /api/orders/seller`
- `PATCH /api/orders/seller/items/:itemId/ship`

### Administration
- `GET /api/admin/overview`
- `GET /api/admin/users`
- `PATCH /api/admin/users/:id/ban`
- `PATCH /api/admin/users/:id/unban`
- `GET /api/admin/listings`
- `PATCH /api/admin/listings/:id/hide`
- `PATCH /api/admin/listings/:id/restore`

### Payments
Stripe checkout and webhook functionality are implemented in the existing checkout routes. Inspect the source files for exact endpoints and implementation details.

## 6. Database

PostgreSQL is used for persistent application data.

Important entities include:
- Users
- Seller profiles
- Products
- Orders
- Order items
- Payments

Database migrations are located under:

`src/db/migrations/`

Important migrations include:
- `001_initial_schema.sql`
- `002_checkout_support.sql`
- `003_product_image_binary_storage.sql`
- `004_seller_fulfillment.sql`
- `005_admin_moderation.sql`

The later migrations introduce seller fulfillment tracking and administrator moderation capabilities.

Do not delete existing database volumes or reset the database.

## 7. Running the Project

From the project root:

```powershell
docker compose up -d --build
```

Check the services:

```powershell
docker compose ps
```

View backend logs:

```powershell
docker compose logs --tail=100 backend
```

Start the frontend separately:

```powershell
cd frontend
npm install
npm run dev
```

The frontend normally runs at:

`http://localhost:3000`

The backend normally runs at:

`http://localhost:5000`

## 8. Important Project Constraints

- Stripe must remain in test mode.
- Never use live Stripe credentials or perform real charges.
- Never expose Firebase service account credentials.
- Never include `.env` files or private credentials in presentations or source archives.
- Preserve existing PostgreSQL data.
- Do not run `docker compose down -v`.
- Do not replace working authentication, payment, webhook, fulfillment, or authorization implementations without a demonstrated need.
- Inspect the source code before making claims about implementation details.

## 9. PowerPoint Presentation Requirements

Create a polished academic project presentation that explains:

1. Project introduction and problem statement.
2. Project objectives.
3. Technology stack.
4. System architecture.
5. Database design and relationships.
6. Customer workflow.
7. Seller workflow.
8. Stripe payment integration.
9. Order fulfillment and tracking.
10. Administrator dashboard and moderation.
11. Docker deployment and infrastructure.
12. Testing and validation.
13. Challenges and implementation decisions.
14. Conclusion and possible future improvements.

### Presentation Guidelines

- Use screenshots from the actual application when available.
- Use architecture diagrams to explain frontend, backend, database, Firebase, and Stripe interactions.
- Use database diagrams where useful.
- Explain the role of each major technology.
- Show realistic application workflows rather than only listing features.
- Keep slides visually consistent and professionally designed.
- Do not invent test results, performance numbers, user counts, or implementation claims.
- Clearly distinguish implemented features from possible future improvements.

## 10. Instructions to the Presentation Agent

Treat this repository as the source of truth.

Before creating slides:
1. Inspect the project structure.
2. Read the README and relevant source files.
3. Inspect database migrations and Docker Compose configuration.
4. Identify the actual frontend pages and backend integrations.
5. Use actual screenshots and source-backed technical details wherever possible.

The final presentation should be suitable for a university software engineering project demonstration.
