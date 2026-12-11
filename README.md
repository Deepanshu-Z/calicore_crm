# CALICORE // Gym Membership CRM

Production-ready Gym CRM built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Prisma ORM + PostgreSQL**, **Zod + React Hook Form**, and **Recharts**.

## Features

- **Add Student (`/`)**: Intake form with name, age, **gender, height (cm), weight (kg), course (Calisthenics / Gymnastics / MMA / Yoga)**, phone, email, package `1M/3M/6M/12M/Custom`, start date and auto-calculated editable expiry. Packages only set the duration — **they carry no fixed price**: the fee section records the **total course fee agreed with that student** (after any discount), the **amount paid now** (full, partial or ₹0) and a **due date** for any balance. Live searchable, package-filtered, paginated member table shows course and dues.
- **Student Profile & Renewal**: Slide-over drawer to edit member details (including gender/course/height/weight), see every fee with its status, collect balance payments, and renew (each renewal raises a new fee, fully or partly paid).
- **Students Data (`/students-data`)**: **Month-wise register** — pick a month (‹ December 2026 ›) to see every student who had an active plan that month, tagged New / Renewed / Plan ending, with what they paid that month and their dues; quick filters (Members, New admissions, Renewals, Plans ending, Paid this month), search and CSV export. **Summary tiles at the top**: members, new admissions, renewals, plans ending (renewed / due / not renewed) and fees collected for the month, plus active members, total pending dues, expiring-in-2-days and expired right now. Separate **Near Expiry (within 2 days)** and **Expired** tabs show WhatsApp alert status per student.
- **Students Analytics (`/student-analytics`)**: One row of simple filters — Year (or all time), Month, Course, Gender, Age group, Package, Status (Active / Expiring soon / Expired) and Payment (Fully paid / Has dues). Shows students, new admissions, renewals, fees collected, pending dues and average fee per plan; a month-by-month admissions & renewals chart (with a table view); breakdowns by course, package, status, gender and age group (click a row to filter by it); and the matching student list with CSV export.
- **Pending Payments (`/payments`)**: Every enrollment/renewal fee with student, total fee, amount paid, remaining balance, due date and status (**Pending / Partially Paid / Paid**, plus an Overdue flag). Collect payments in instalments, edit fees, filter, search, export CSV.
- **WhatsApp Alerts (`/notifications`, admin)**: Automatic message to the owner **2 days before** a plan expires and again **when it expires**, with student name, mobile, course, plan, expiry date and pending payment. Each alert is sent once per plan, failed sends are retried, and there is a full alert log plus "Run check now" and "Send test" buttons.
- **Expenses (`/expenses`)**: Expense name, category, amount, date, payment mode, remarks and paid/unpaid status. **Categories are free text typed by the gym** (no preset list); the form only suggests categories you have used before. Monthly view, category breakdown, CSV export. Staff can add expenses; only admins can edit or delete them.
- **Staff & Salaries (`/staff`, admin)**: Employee records (name, age, date of joining, salary, phone, designation). **Aadhaar and bank details are encrypted with AES-256-GCM**, shown masked, and decrypted only when an admin clicks to view them. Monthly salary sheet per employee: total salary, paid yes/no, amount paid, remaining, payment date and leaves taken, with a payment history (advances and part-payments supported).
- **Profit & Loss (`/profit-loss`, admin)**: Monthly and yearly dashboard. **Net = Inflow − Expenses − Salaries** using amounts actually received/paid, shown next to what is still pending (student dues, unpaid bills, unpaid salaries) and an "if everything is settled" figure. Charts, month-by-month statement and CSV export.
- **Revenue Analytics (`/analytics`)**: Date range presets, revenue, active/new/total students, renewal rate & churn, packages sold, revenue over time and package mix.
- **Authentication**: Role-based (`admin` / `staff`) JWT cookie auth. Staff cannot see Profit & Loss, Staff & Salaries or WhatsApp Alerts (hidden in the menu and blocked in the API).

Everything is connected: enrolling or renewing raises a fee that appears in Pending Payments; collecting a payment updates the student, Pending Payments, Analytics and P&L; expenses and salary payments flow into P&L; WhatsApp alerts include each student's outstanding balance.

## Setup & Installation

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure `.env`** (see `.env.example` for every option):
   ```env
   DATABASE_URL="postgresql://postgres:YOUR_PASSWORD@localhost:5432/calicore_gym?schema=public"
   JWT_SECRET="your-long-random-secret"
   DATA_ENCRYPTION_KEY="another-long-random-secret"   # encrypts Aadhaar & bank details
   ```
   Generate secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`.
   **Back up `DATA_ENCRYPTION_KEY`** and use the same value everywhere the app runs. If it is lost, stored Aadhaar/bank details cannot be decrypted.

3. **Push Prisma schema & seed demo data**:
   ```bash
   npx prisma generate
   npx prisma db push
   npm run db:seed        # demo data only: DELETES existing students, fees, expenses and staff
   ```

   **Upgrading an existing database** (keeps your data): run `npx prisma db push`, then `npm run db:backfill` once.
   The backfill creates a fully-paid fee record for each payment made before fee tracking existed, so older
   enrollments show up in fee history and Profit & Loss. Preview first with `npm run db:backfill -- --dry`.

4. **Run the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) and sign in with:
   - **Admin**: `admin@calicore.gym` / `admin123`
   - **Staff**: `staff@calicore.gym` / `staff123`

## WhatsApp alerts

Alerts go to the number in `WHATSAPP_ADMIN_NUMBER` (with country code, e.g. `+919876543210`). Pick one provider in `.env` and restart the server:

| `WHATSAPP_PROVIDER` | Best for | Required variables |
|---|---|---|
| `callmebot` | Free alerts to your own WhatsApp. Message the CallMeBot number once to get an API key ([guide](https://www.callmebot.com/blog/free-api-whatsapp-messages/)). | `CALLMEBOT_API_KEY` |
| `twilio` | Business sender via Twilio | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_WHATSAPP_FROM` (+ `TWILIO_CONTENT_SID` for a template) |
| `meta` | WhatsApp Cloud API | `META_WHATSAPP_TOKEN`, `META_WHATSAPP_PHONE_NUMBER_ID` (+ `META_WHATSAPP_TEMPLATE`) |

Twilio and Meta only deliver free-form text inside WhatsApp's 24-hour window. For dependable alerts, create an approved **utility template** with 7 body variables, for example:

```
{{1}}
Student: {{2}}
Mobile: {{3}}
Course: {{4}}
Plan: {{5}}
Expiry date: {{6}}
Pending payment: {{7}}
```

Then open **WhatsApp Alerts** in the app and press **Send test** to confirm the setup.

**Scheduling.** When the app runs as a normal server (`npm start` / `npm run dev`), a built-in scheduler checks every 30 minutes between `WHATSAPP_SEND_FROM_HOUR` and `WHATSAPP_SEND_TO_HOUR` (default 9:00–21:00, server local time; set `TZ=Asia/Kolkata` on the server). On serverless hosts set `NOTIFICATION_SCHEDULER=off` and call `GET /api/cron/sync-expiry` once a day with `Authorization: Bearer $CRON_SECRET` (e.g. Vercel Cron or cron-job.org). That endpoint also marks lapsed memberships expired and prepares the current month's salary sheet. Each alert is sent at most once, so running both is safe.
