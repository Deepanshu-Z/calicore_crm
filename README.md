# CALICORE // Gym Membership CRM

Production-ready Gym CRM built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Prisma ORM + PostgreSQL**, **Zod + React Hook Form**, and **Recharts**.

## Features

- **Add Student (`/`)**: Single-entry intake form (name, age 5–100, amount paid, package `1M/3M/6M/12M/Custom`, payment method, phone, email, start date, and auto-calculated editable expiry date) + live searchable, package-filtered, paginated member table.
- **Student Profile & Renewal**: Slide-over profile drawer to edit member info/expiry, inspect renewal & transaction history, and renew packages (extends from current expiry if active, or from today if expired, creating a renewal `Transaction` and `RenewalHistory` log).
- **Students Data (`/students-data`)**: Two lifecycle tabs with counts and quick Renew actions:
  - **Near Expiry** (expiring within 7 days)
  - **Expired** (expiry date passed)
- **Analytics (`/analytics`)**: Date range presets (`Today`, `Last 7 Days`, `Last 30 Days`, `This Month`, `Last 3 Months`, `Custom Range`), total revenue, active/new/total students, average revenue per student, renewal rate & churn, packages sold breakdown highlighting the top seller, plus Recharts Revenue Over Time and Package Mix charts.
- **Authentication & Expiry Sync**: Role-based (`admin` / `staff`) JWT cookie authentication (`jose` + `bcryptjs`) and automated on-read + cron (`/api/cron/sync-expiry`) membership expiry updates.

## Setup & Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure PostgreSQL in `.env`**:
   Update `DATABASE_URL` in `.env` with your PostgreSQL username, password, host, and database name:
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/calicore_gym?schema=public"
   JWT_SECRET="your-long-random-secret"
   ```

3. **Push Prisma schema & seed demo data**:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed
   ```

4. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and sign in with:
   - **Admin**: `admin@calicore.gym` / `admin123`
   - **Staff**: `staff@calicore.gym` / `staff123`
