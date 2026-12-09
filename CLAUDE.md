# CLAUDE.md

Guidance for Claude Code when working on this repository.

## Project overview

A single-pharmacy medicine delivery app for India. The customer uploads a photo of a prescription, a registered pharmacist verifies it and sends a proforma invoice, the customer approves and pays by cash on delivery (COD), and the pharmacy delivers. Online payment (Razorpay) is built but deferred until after launch.

- All medicines come from ONE pharmacy. There is no multi-vendor logic.
- The pharmacy's existing software remains the source of truth for stock, prices, GST rates and final tax invoices. This app only reads that data through its API (invoices are created in the pharmacy software, then pulled in). Do NOT build an inventory module or a GST invoice generator.
- The pharmacy software, and its API are still to be confirmed. Put every call to it behind one adapter interface (see "Pharmacy software integration") so the app does not depend on a specific vendor.

## Stack

| Part                                           | Technology                                                               |
| ---------------------------------------------- | ------------------------------------------------------------------------ |
| Customer app (Android first, iOS later)        | Expo (React Native), TypeScript, Expo Router                             |
| Pharmacist, admin and rider web dashboard      | Next.js (App Router), TypeScript                                         |
| Database, auth, file storage, server functions | Supabase (PostgreSQL, Auth, Storage, Row Level Security, Edge Functions) |
| Online payments (later, not at launch)         | Razorpay (UPI, cards, net banking)                                       |
| Messaging                                      | Expo push notifications; WhatsApp via Meta Cloud API for key events only |
| Validation                                     | Zod, shared between apps                                                 |
| Builds and updates                             | EAS Build and EAS Update                                                 |

Suggested layout (pnpm workspace):

```
apps/mobile        Expo customer app (also hosts the rider screens if kept in one app)
apps/dashboard     Next.js pharmacist and admin dashboard
packages/shared    Zod schemas, types, constants, order state machine
supabase/          migrations, seed data, edge functions, RLS tests
```

## Core flow and order states

1. Customer uploads one or more prescription photos and picks an address.
2. Pharmacist reviews the prescription: approve, reject, or request a clearer photo.
3. Pharmacist builds a proforma from live pharmacy stock and prices, flagging out-of-stock items and substitutes.
4. Customer approves, edits or rejects the proforma.
5. On approval, stock is re-checked live. The pharmacist creates the invoice in the pharmacy software (never in this app) and enters the invoice number in the dashboard. The app then pulls the invoice details and PDF by that number and stores them.
6. Customer chooses COD (online payment is deferred; the `paid` path stays in the state machine for later).
7. Pharmacy packs the order, a rider delivers it, and a delivery OTP confirms handover. COD cash is recorded.

Order states (keep ONE state machine in `packages/shared`, and make every transition go through it):

`prescription_submitted` -> `under_review` -> (`needs_clarification` | `rejected` | `proforma_sent`) -> (`proforma_rejected` | `approved`) -> `invoice_created` -> `payment_pending` -> `paid` or `cod_confirmed` -> `packing` -> `out_for_delivery` -> `delivered`. Also `cancelled` and `delivery_failed`.

## Features

### MVP (first release)

Customer app

- Email and password login; the address is confirmed once with a 6 digit code emailed through Resend (phone OTP waits for DLT registration)
- Prescription photo upload (several photos per order)
- Saved addresses and delivery pincode check
- Proforma review: approve, reject or request changes
- Cash on delivery (online payment is Phase 2)
- Live order status and push notifications
- Order history and invoice download

Pharmacist dashboard (web)

- Prescription queue with zoomable image viewer
- Approve, reject, or ask for a clearer photo, with a reason
- Medicine search showing price, stock, batch and expiry (from the pharmacy software)
- Proforma builder with substitutes and out-of-stock flags
- Order packing status and delivery assignment

Pharmacy software integration (API)

- Read medicines, prices, GST rates, stock, batch and expiry
- Stock cache refreshed every few minutes, with a live re-check when the customer approves
- Invoices are created in the pharmacy software, not in this app. The pharmacist enters the invoice number on the order in the dashboard
- Pull the invoice details (number, date, line items, GST breakup, totals) and the PDF by invoice number (read-only)
- Copy the PDF to a private Supabase bucket; show the details in the app and let the customer download the PDF through a short-lived signed URL
- Check the invoice total against the approved proforma and flag any mismatch to the pharmacist before payment
- Sync log, error alerts and retry for failed reads
- Fallback if the API has no PDF endpoint: the pharmacist uploads the PDF

Delivery

- Rider view with assigned orders, address and call button
- Delivery OTP confirmation
- COD cash collection and daily reconciliation

Admin

- Staff accounts and roles: pharmacist, packer, rider, admin
- Delivery area, delivery fee and minimum order settings
- Refunds and cancellations
- Audit log of who viewed or changed a prescription

Compliance and security

- Private encrypted storage for prescription images, with restricted staff access
- Pharmacy licence number and pharmacist name shown in the app
- Privacy policy and terms for the app stores
- Schedule X drugs blocked; the Schedule H/H1 register is kept in the pharmacy software (to be confirmed)

### Phase 2 (later)

- Online payment (UPI, cards) via Razorpay. The signature check, idempotent payment events and `razorpay-webhook` Edge Function already exist but are not deployed; only deploy them and set the Razorpay secrets when this is switched on
- Reorder from a past prescription
- OTC and wellness product catalog with cart
- Refill reminders
- Failed delivery handling workflow
- Reports on sales, COD cash and top medicines
- Phone verification by SMS or WhatsApp OTP, once DLT registration is done
- iPhone release (Apple Developer account)

Do not build Phase 2 items unless asked. Keep the data model open enough that they can be added without rewrites.

## Pharmacy software integration

- Define one TypeScript interface, for example `PharmacyProvider`, with methods such as `searchMedicines`, `getStock`, `getInvoice`, `getInvoicePdf`. There is no `createInvoice`: this app never writes invoices to the pharmacy software. Each vendor or fallback implementation lives behind the interface.
- Provide a `ManualInvoiceProvider` fallback: the pharmacist enters the invoice number and uploads the PDF.
- Validate every invoice response with a shared Zod `InvoiceSchema`, store money in paise, and reject an invoice number that is not found or already linked to another order (unique constraint).
- Call the pharmacy API ONLY from server code (Edge Functions or Next.js route handlers). Never put its keys or URL in the mobile app.
- Cache medicines and stock in Supabase and refresh on a schedule. Always re-check live stock when the customer approves a proforma.
- Every call is logged (request id, status, duration, no patient data). Failed reads raise an alert and the pharmacist can retry.
- Treat the pharmacy software as unavailable some of the time. The app should degrade gracefully with a clear message, not crash.

## Compliance rules (India)

- Use GST, not VAT. Final tax invoices come from the pharmacy software.
- A registered pharmacist must approve every order that contains prescription drugs before it is invoiced or dispatched. No code path may skip this.
- Schedule H and H1 drugs need a valid prescription. Schedule X drugs are blocked in the app.
- Prescription images are health data under India's DPDP Act. Collect only what is needed, restrict access, log access, and honour deletion requests within legal retention limits.
- Online medicine sale has no dedicated e-pharmacy law yet. Keep the pharmacy licence number and pharmacist name visible, and keep the sale running through the licensed pharmacy.

## Coding practices

General

- TypeScript in strict mode everywhere. No `any` without a comment explaining why.
- Keep functions small and single-purpose. Prefer clear names over comments, and add a comment only for the reason behind non-obvious code.
- Validate all external input (API bodies, webhooks, form data, deep links) with Zod at the boundary. Share schemas between apps and server code.
- Handle errors explicitly. Return typed results or throw typed errors; never swallow exceptions. Show users plain-language messages and log the technical detail.
- No dead code, no commented-out code, no stray `console.log` in committed code.

Data and money

- Store money as integers in paise, never floats. Format only at display time.
- Store timestamps in UTC and display in Asia/Kolkata.
- Order status changes only through the shared state machine, and every change writes an `order_events` row (who, when, from, to).
- Use database migrations through the Supabase CLI for every schema change. Never edit the production schema by hand.

Security and privacy

- Enable Row Level Security on EVERY table, with policies per role (customer, pharmacist, packer, rider, admin). Test the policies.
- The Supabase service role key lives only on the server. It must never appear in the mobile app or in client bundles.
- Prescription images go in a private bucket. Serve them only through short-lived signed URLs, and only to the order's customer and authorised staff. Log each staff view.
- Never log prescription content, phone numbers, addresses or tokens. Mask them in error reports.
- Secrets come from environment variables. Commit a `.env.example` with names only, never real values.
- Verify Razorpay webhook signatures. Make webhook handling idempotent so a repeated event cannot double-pay or double-ship an order. Confirm payment status on the server; never trust the client.
- Rate-limit email code requests and add attempt limits to prevent abuse (Supabase Auth limits in `supabase/config.toml`).

Mobile (Expo)

- Compress prescription photos before upload (about 1600 px on the long side), but keep text readable. Show upload progress and allow retry.
- Handle poor connectivity: queue uploads, show offline states, and avoid duplicate orders on retry.
- Request camera and notification permissions only when needed, with a clear reason.
- Store the session in secure storage. Use EAS Update for small fixes, and a new build for native changes.
- Keep screens thin. Put data access in hooks or a data layer, not inside components.

Web dashboard (Next.js)

- Check the user's role on the server for every page and action, not only in the UI.
- Design for desktop use by staff: keyboard-friendly queue, large image viewer, fast search.
- Use server-side data fetching where it keeps secrets and logic off the client.

Testing and quality

- Unit-test the order state machine, proforma and total calculations, and Zod schemas.
- Test RLS policies with one test per role and table for read and write.
- Test the pharmacy adapter with mocked responses, including timeouts and errors.
- Add end-to-end tests for the main path: upload, review, proforma, approve, pay, deliver.
- Run lint, type-check and tests before every commit. Do not merge failing checks.

Git and workflow

- Small, focused commits with conventional messages (`feat:`, `fix:`, `chore:`, `refactor:`, `test:`, `docs:`).
- Work on feature branches and open pull requests. Never commit directly to `master`.
- Never delete a branch, local or remote, unless the user explicitly asks. This includes after a merge (no `git branch -d`/`-D`, no `git push --delete`, no `--delete-branch` on PR merge).
- Never commit secrets, keys, `.env` files, or real patient data. Use fake data for seeds and tests.
- Update this file when the stack, features, or rules change.

## Environment variables (names only)

```
SUPABASE_URL
SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY        # server only
RAZORPAY_KEY_ID
RAZORPAY_KEY_SECRET              # server only
RAZORPAY_WEBHOOK_SECRET          # server only
PHARMACY_API_BASE_URL            # server only, once confirmed
PHARMACY_API_KEY                 # server only, once confirmed
WHATSAPP_ACCESS_TOKEN            # server only
WHATSAPP_PHONE_NUMBER_ID
EXPO_ACCESS_TOKEN                # server only, optional (Expo enhanced push security)
RESEND_API_KEY                   # server only, SMTP password for Supabase Auth emails (set in the Supabase dashboard)
EXPO_PUBLIC_SUPABASE_URL
EXPO_PUBLIC_SUPABASE_ANON_KEY
```

## Open questions (confirm before building the related part)

- Which pharmacy software is used, does it have an API, is access free, and can the API return an invoice and its PDF by invoice number? Is it cloud-based or installed on one computer?
- Which pincodes does delivery cover, and who delivers: own riders or a partner?
- Who is the registered pharmacist responsible for verifying orders?
- Android only at launch, or iPhone as well?
- Does the pharmacy software already keep the Schedule H/H1 register?

## Commands

```
pnpm install      # install workspace dependencies
pnpm lint         # ESLint across the repo
pnpm typecheck    # tsc in every package
pnpm test         # Vitest in every package
pnpm format       # Prettier
pnpm exec supabase start       # local Supabase stack (needs Docker Desktop running)
pnpm exec supabase test db     # pgTAP RLS tests in supabase/tests/database
pnpm exec supabase db push --remote   # apply migrations to the linked project (default target is local)
pnpm exec supabase functions serve    # run Edge Functions locally (needs Docker Desktop running)
pnpm exec supabase functions deploy <name>   # deploy one Edge Function to the linked project
pnpm --filter @minshospital/dashboard dev    # staff dashboard on http://localhost:3000 (needs apps/dashboard/.env.local)
pnpm --filter @minshospital/mobile start     # Expo dev server for the customer app
```

Staff sign in to the dashboard with email and password; customers sign up in the mobile app with email and password and confirm the address with a 6 digit emailed code (`signUp`, then `verifyOtp` with type `signup`). Forgot password uses the same code (type `recovery`). The auth emails go through Resend SMTP and the templates in `supabase/templates` show `{{ .Token }}`, never a link. The phone number is only a delivery contact on addresses, not an identity. The password policy (8 or more characters with upper case, lower case and a digit) lives in `supabase/config.toml` and the shared `PasswordSchema`, which staff passwords also follow. A new auth user is always a `customer`. Customers can delete their account in the app: the `delete-account` Edge Function calls `anonymise_customer` (service role only), which clears the name, phone, addresses, push tokens and prescription images, keeps orders and invoices for record retention, and bans and renames the login; it refuses while an order is in progress. An admin creates staff logins on `/admin/staff` with a temporary password; `admin_onboard_staff` then sets the role and `must_change_password`, and the staff member must set their own password at `/account/password` before using the dashboard. Role changes go through `admin_set_staff_role` (admins cannot change their own role). The dashboard reads Supabase env vars on the server only (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) and uses the service role only for two things: signing prescription URLs after `log_prescription_view` has passed, and creating (or rolling back) a staff auth user in the admin-only `createStaffAction`. Next.js 16 uses `src/proxy.ts` (formerly middleware) for session refresh.

The Supabase CLI is a dev dependency, so always run it through `pnpm exec`. Edge Functions live in `supabase/functions` and import pure logic from `packages/shared` (relative imports carry `.ts` extensions so Deno can resolve them). Keep decision logic in `packages/shared` behind ports and keep the functions thin.

Push notifications: a trigger on `order_events` queues customer-facing changes in `notification_outbox`; a `pg_cron` job calls the `dispatch-notifications` Edge Function every minute through `pg_net`, which sends them with Expo and retries failures. The job reads Vault secrets `project_url` and `service_role_key` and does nothing until both exist. The mobile app needs `extra.eas.projectId` (from `eas init`) and a development build to receive push; Expo Go cannot.

Delivery: packers or pharmacists start packing (`start_packing`); pharmacists or admins assign a rider (`assign_rider`, the only way to set `orders.assigned_rider_id`); `dispatch_order` moves the order out for delivery and issues a 4-digit code that only the customer can read (`delivery_otp_codes`). The rider confirms on `/rider/[id]` through `confirm_delivery`, which checks the code (5 attempts, then locked), requires the COD cash to match the amount due, and is the only path to `delivered`, because `transition_order` refuses `delivered` without a verified code. Admins reconcile cash per rider per day on `/admin/cod`.
