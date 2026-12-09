# Mins Hospital Pharmacy – Mobile App UI Spec

Use this document to design and build a polished UI for the customer app. **Only the presentation layer (screens and components) needs to change.** The data hooks listed below already work. Keep their names and signatures, and call them from the new screens.

## 1. What the app is

The customer app for a single licensed pharmacy in India, which delivers medicines to the customer's home.

1. The customer photographs a prescription and picks a delivery address.
2. A registered pharmacist checks it and sends a **proforma** (a quote) listing medicines, prices and any substitutes.
3. The customer **approves**, **requests changes** or **rejects** the quote.
4. The pharmacy creates the **tax invoice** (GST), and the customer can view it and download the PDF.
5. The customer chooses **Cash on Delivery** (online payment comes later).
6. The pharmacy packs the order and a rider delivers it. The customer gives the rider a delivery OTP.

The audience is everyday Indian customers, including older people. The app should feel trustworthy, medical and simple, with large text and tap targets, plain English and few steps. Show prices in Indian Rupees (₹), for example ₹1,234.50, and times in IST.

## 2. Tech constraints

- **Expo (React Native) with TypeScript, using Expo Router** (file-based routes in `apps/mobile/app/`).
- There is currently no UI library. Plain `StyleSheet` is fine, or you can suggest one lightweight option such as React Native Paper or NativeWind. Avoid heavy native modules: the app runs in **Expo Go**.
- It's Android first; iOS comes later.
- The brand colour is currently green `#0a7d4f`, with error red `#b00020`. Treat these as a starting point; a new palette is welcome.
- Screens must stay **thin**: no direct database calls in components. Use the hooks in §6.

## 3. Navigation (routes)

| Route          | File                        | Purpose                                                         |
| -------------- | --------------------------- | --------------------------------------------------------------- |
| `/login`       | `app/(auth)/login.tsx`      | Email and password login (also `/signup`, `/verify`, `/forgot`) |
| `/`            | `app/(app)/index.tsx`       | Home: list of my orders, plus "Upload a prescription"           |
| `/orders/new`  | `app/(app)/orders/new.tsx`  | New order: add prescription photos and choose an address        |
| `/orders/[id]` | `app/(app)/orders/[id].tsx` | Order detail: status, quote review, invoice, COD                |
| `/addresses`   | `app/(app)/addresses.tsx`   | Add a delivery address                                          |

`app/_layout.tsx` sends a signed-out user to `/login` and a signed-in user to `/`. Keep this logic.
There is currently **no header, tab bar or back-button styling**, so a design for these is needed. A suggested layout is a bottom tab bar with **Orders**, **Upload** and **Account**, plus a stack header on the detail screens.

## 4. Screens in detail

### 4.1 Login (`/login`)

Customers sign in with email and password. Four screens in `app/(auth)/`:

- **`/login`**: Email and Password fields, **Log in** button, links to **Forgot password?** and **Create an account**. An account whose email is not confirmed yet is sent to `/verify` and a new code is emailed.
- **`/signup`**: Full name, Email and Password (8 or more characters with upper case, lower case and a digit). **Create account** emails a 6 digit code and opens `/verify`.
- **`/verify`**: "Enter the 6 digit code" with 6 OTP boxes, **Verify** button and a 45 second resend timer. A correct code signs the customer in.
- **`/forgot`**: step 1 asks for the email and sends a code; step 2 takes the code and a new password.

**Shared:** an error message in red appears below, for example for a wrong code or too many attempts.
Nice additions: a resend-code timer, and the pharmacy licence number and pharmacist name in the footer (a compliance requirement; placeholder text is fine).

### 4.2 Home / My orders (`/`)

- Primary button: **Upload a prescription** (goes to `/orders/new`). This is the main call to action, so make it prominent, for example a large card or a floating action button.
- Order list with pull-to-refresh. Each row shows:
  - **Status**, shown as a coloured badge (see §5)
  - **Date placed**, in IST, for example "28 Nov 2026, 10:32 am"
  - Tapping a row opens `/orders/[id]`.
- Empty state: "You have no orders yet." Make this a friendly illustration with an upload button.
- An error message is shown if loading fails.

### 4.3 New order (`/orders/new`)

**Section: Prescription photos**

- Thumbnail grid of the photos picked so far. Each is about 90×120 and portrait. Adding a remove (×) button on each thumbnail is recommended.
- Two buttons: **Take photo** (camera) and **Choose from gallery** (multi-select).
- Camera permission denied: alert "Camera needed: Allow camera access to photograph your prescription."

**Section: Delivery address**

- A radio list of saved addresses, one line each: "Name, House/street, City Pincode". The first one is selected by default.
- Link: **Add an address** (goes to `/addresses`).
- No address: alert "Address needed: Add a delivery address first."

**Upload and submit**

- Progress text while uploading: "Uploading 2 of 3 photos". A progress bar would be better.
- Error text in red.
- Button: **Submit prescription**, which shows "Submitting..." and is disabled while busy.
- On success it goes back to Home.

### 4.4 Add address (`/addresses`)

The form fields, in order:

| Field         | Label               | Keyboard          | Required |
| ------------- | ------------------- | ----------------- | -------- |
| recipientName | Name                | text              | yes      |
| phone         | Mobile number       | numeric           | yes      |
| line1         | House, street       | text              | yes      |
| line2         | Area (optional)     | text              | no       |
| landmark      | Landmark (optional) | text              | no       |
| city          | City                | text              | yes      |
| state         | State               | text              | yes      |
| pincode       | Pincode             | numeric, 6 digits | yes      |

- Button: **Save address**. On success it goes back.
- Error messages are shown in red, for example:
  - "Enter a valid 6-digit pincode"
  - "Sorry, we do not deliver to this pincode yet."
  - "Delivery areas are not set up yet. Please try again later."
  - "We could not save the address. Please try again."
- The form currently uses placeholders only. Use proper floating labels, and show errors inline under each field.

### 4.5 Order detail (`/orders/[id]`)

This is pull-to-refresh, and its sections appear depending on the order status.

**Header**

- Status (badge plus a large title), and "Placed 28 Nov 2026, 10:32 am".
- A **status timeline or stepper** is recommended: Submitted → Under review → Quote sent → Approved → Invoice → Packing → Out for delivery → Delivered.

**Proforma (quote)** is shown when a quote exists.

- Title: "Proforma (quote)"
- One row per medicine:
  - "Name × qty" on the left and the line price on the right
  - "Substitute for X" in grey when it is a substitute
  - "Out of stock" in red, with the row dimmed and the price showing "Not charged"
- Totals: **Medicines**, **Includes GST**, **Delivery**, and **Total** in bold.
- Note: "Prices are confirmed on the final tax invoice from the pharmacy."

**Review controls** appear only when the status is `proforma_sent`.

- Main button: **Approve quote**. While busy it shows "Checking stock...".
- Text buttons: **Request changes** (green) and **Reject** (red).
- Choosing either opens a text box with a 500-character limit:
  - Changes: placeholder "What should the pharmacist change?", button **Send change request**
  - Reject: placeholder "Why are you rejecting this quote?", button **Reject quote** in red
  - **Back** link
- A bottom sheet or modal would work well for this.

**Tax invoice** is shown from `payment_pending` onwards.

- Rows: Invoice no., Date, then **either** IGST **or** CGST and SGST, followed by Includes GST and **Invoice total** in bold.
- Link: **Download invoice (PDF)**, if a PDF exists.
- When the status is `payment_pending`, a main button: **Pay cash on delivery**. While busy it shows "Confirming...".
- When the status is `cod_confirmed`, show the text "Cash on delivery confirmed. Keep the amount ready for the rider."

## 5. Order statuses (for badges and the timeline)

| Status value           | Suggested customer label    | Suggested colour      |
| ---------------------- | --------------------------- | --------------------- |
| prescription_submitted | Submitted                   | blue                  |
| under_review           | Pharmacist reviewing        | blue                  |
| needs_clarification    | Clearer photo needed        | amber                 |
| rejected               | Prescription rejected       | red                   |
| proforma_sent          | Quote ready – please review | amber (action needed) |
| proforma_rejected      | Quote declined              | grey                  |
| approved               | Approved                    | green                 |
| invoice_created        | Invoice being prepared      | blue                  |
| payment_pending        | Choose payment              | amber (action needed) |
| paid                   | Paid                        | green                 |
| cod_confirmed          | Cash on delivery            | green                 |
| packing                | Packing                     | blue                  |
| out_for_delivery       | Out for delivery            | blue                  |
| delivered              | Delivered                   | green                 |
| cancelled              | Cancelled                   | grey                  |
| delivery_failed        | Delivery failed             | red                   |

At present the app shows the raw value with underscores replaced, for example "proforma sent". A single `statusLabel(status)` helper should be added and used everywhere.

## 6. Data hooks (do not change; call these from the screens)

All hooks are in `apps/mobile/src/hooks/`.

```ts
useSession(): { session, loading }

useAuthActions(): {
  busy: boolean; error: string | null;
  signUp(input: { fullName: string; email: string; password: string }): Promise<AuthResult>;
  confirmSignUp(email: string, code: string): Promise<AuthResult>;
  resendSignUpCode(email: string): Promise<AuthResult>;
  signIn(input: { email: string; password: string }): Promise<AuthResult>;
  requestReset(email: string): Promise<AuthResult>;
  confirmReset(input: { email: string; code: string; newPassword: string }): Promise<AuthResult>;
}

useOrders(): {
  orders: { id: string; status: string; createdAt: string }[];
  loading: boolean; error: string | null; refresh(): Promise<void>;
}

useOrder(orderId: string): {
  order: { id: string; status: string; createdAt: string } | null;
  proforma: {
    id: string; version: number;
    subtotalPaise: number; gstIncludedPaise: number;
    deliveryFeePaise: number; totalPaise: number;
    lines: { id: string; name: string; quantity: number;
             unitPricePaise: number; inStock: boolean;
             substituteFor: string | null }[];
  } | null;
  invoice: {
    invoiceNumber: string; invoiceDate: string;
    cgstPaise: number; sgstPaise: number; igstPaise: number;
    totalPaise: number; pdfPath: string | null;
  } | null;
  loading: boolean; error: string | null; refresh(): Promise<void>;
}

useAddresses(): {
  addresses: { id: string; recipientName: string; phone: string; line1: string;
               line2?: string; landmark?: string; city: string; state: string;
               pincode: string }[];
  loading: boolean; error: string | null;
  addAddress(input: unknown): Promise<boolean>;
}

useCreateOrder(): {
  submit(addressId: string, photos: { uri: string; width: number; height: number }[]):
    Promise<string | null>;   // returns the new order id
  busy: boolean; progress: { done: number; total: number } | null; error: string | null;
}

useProformaActions(orderId: string, onDone: () => Promise<void>): {
  approve(): Promise<void>;
  decline(decision: "reject" | "changes", text: string): Promise<boolean>;
  busy: boolean; error: string | null;
}

useInvoiceActions(orderId: string, onDone: () => Promise<void>): {
  confirmCod(): Promise<void>;
  openPdf(pdfPath: string): Promise<void>;
  busy: boolean; error: string | null;
}
```

Money is stored as **integers in paise**. Format it with `formatRupees(paise)` from `@minshospital/shared/money`. Format dates with `formatIst(iso)` from `@minshospital/shared/display`.
**Do not import from the root `@minshospital/shared`** in the app. It pulls in server-only code and breaks the bundle. Use the subpaths `/money`, `/display`, `/schemas` or `/proforma`.

## 7. Missing UI that should be designed

These are not built yet. Design them, and add simple screens where noted.

- **Account screen**: the user's name and email, a **Log out** button (call `supabase.auth.signOut()` from `src/lib/supabase`), a list of saved addresses, and links to Privacy Policy and Terms.
- **Pharmacy info**: the licence number and registered pharmacist name, visible somewhere permanent, such as the Account screen or the login footer. This is a legal requirement in India.
- **Order detail extras**: the status timeline, prescription photo thumbnails, the delivery address, and a reason banner when the order is rejected or needs a clearer photo.
- **Loading skeletons** for lists and the order detail, plus **offline and error states** with a Retry button.
- **App icon and splash screen.**

## 8. What to ask ChatGPT for

> "Using this spec, give me a design system (colours, typography, spacing, a component list) and then the full TypeScript code for each screen file listed in §3, plus shared components in `apps/mobile/src/components/`. Keep using the existing hooks exactly as listed in §6. Use Expo Router, React Native StyleSheet, and only libraries that work in Expo Go."
