# MediLoop AI — Healthcare & Medicine Take-Back Platform

MediLoop AI is a healthcare platform for prescription-based medicine ordering, timed medication reminders, order tracking, and medicine take-back (including unidentified medicines) with a verified environmental-impact profile.
- Context: Chennai, Tamil Nadu, India
- Currency: Indian Rupee (₹)
- Palette: Sage Green `#3f7d58`, Soft Green Highlight `#e6f1ea`, Page Background Cream `#faf7f0`, Light Theme

---

## Part A: Front End

### Step A-1: Project Setup, Theme, Layout, Routing, Guards, Mock API, Seed Data

#### Quick Start
1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Start Development Server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.
3. **Production Build:**
   ```bash
   npm run build
   ```

---

### Environment Variables

Defined in `.env`:
```ini
VITE_USE_MOCK=true
VITE_API_BASE_URL=http://localhost:8080/api/v1
```

- When `VITE_USE_MOCK=true`, the application operates with the self-contained in-browser localStorage mock store (`/src/api/mockApi.js` and `/src/api/store.js`).
- When `VITE_USE_MOCK=false`, API requests route to `/src/api/restApi.js` targeting `VITE_API_BASE_URL`.

---

### Demo Accounts (Mock Mode)

In Mock Mode (`VITE_USE_MOCK=true`), use the top-bar demo role switcher or log in with credentials:

| Name | Role | Email | Password | Seed Data Highlights |
|---|---|---|---|---|
| **Priya Raman** | Customer | `priya@demo.com` | `Demo@1234` | 0 verified contributions |
| **Karthik S** | Customer | `karthik@demo.com` | `Demo@1234` | 9 verified contributions (ready for Milestone 10 badge) |
| **Dr. Meena** | Pharmacist | `meena@demo.com` | `Demo@1234` | Access to Review Queue and Orders |
| **GreenCycle** | Collection Partner | `partner@greencycle.com` | `Demo@1234` | Access to Collection Requests |
| **Admin** | Admin | `admin@mediloop.in` | `Admin@9999` | Access to Dashboard, Orders & Inventory, Users, Audit Log |

---

### Navigation & Role Guarding

- **Customer:** Dashboard (`/customer/dashboard`), Order Medicines (`/customer/order`), My Orders (`/customer/orders`), Take-back (`/customer/takeback`), MediEarth Impact (`/customer/impact`).
- **Pharmacist:** Review Queue (`/pharmacist/review`), Orders (`/pharmacist/orders`).
- **Collection Partner:** Collection Requests (`/partner/requests`).
- **Admin:** Dashboard (`/admin/dashboard`), Orders & Inventory (`/admin/orders-inventory`), Users (`/admin/users`), Audit Log (`/admin/audit-log`).
- **Role Guards:** Route guards redirect unauthorized roles directly to `/access-denied`.
- **Top Bar:** Role switcher (mock mode), Language toggle (EN / தமிழ் navigation labels), user name, logout button.
- **Safety Footer:** "Prototype with sample data. Not for real medical use. Not a replacement for professional medical advice."

---

### Mock API to Endpoint Mapping

All data access goes strictly through `/src/api/index.js`, which exports either `mockApi` or `restApi` based on `VITE_USE_MOCK`.

| Function | Endpoint (Part B / C) | Purpose |
|---|---|---|
| `login(email, password)` | `POST /api/v1/auth/login` | User authentication |
| `register(data)` | `POST /api/v1/auth/register` | Customer registration |
| `logout()` | `POST /api/v1/auth/logout` | Session invalidation |
| `forgotPassword(email)` | `POST /api/v1/auth/forgot-password` | Simulated recovery |
| `getMe()` | `GET /api/v1/auth/me` | Current session / profile |
| `getMedicinesCatalogue(query)` | `GET /api/v1/medicines` | Catalogue search & filter |
| `uploadPrescription(file)` | `POST /api/v1/prescriptions` | Upload & OCR analysis |
| `getPrescriptionList()` | `GET /api/v1/prescriptions` | Customer prescriptions |
| `getPrescriptionById(id)` | `GET /api/v1/prescriptions/{id}` | Prescription details |
| `updatePrescriptionItems(id, items)`| `PATCH /api/v1/prescriptions/{id}/items` | Edit frequency / dosage |
| `confirmPrescription(id)` | `POST /api/v1/prescriptions/{id}/confirm` | Submit to pharmacist review |
| `placeOrder(orderData, idempotencyKey)`| `POST /api/v1/orders` | Place medicine order |
| `getOrderList()` | `GET /api/v1/orders` | Customer order history |
| `getOrderById(id)` | `GET /api/v1/orders/{id}` | Order details |
| `getPharmacistPrescriptions(status)`| `GET /api/v1/pharmacist/prescriptions`| Review queue |
| `prescriptionDecision(id, decision, reason)`| `POST /api/v1/pharmacist/prescriptions/{id}/decision`| Approve / Clarify / Reject |
| `getPharmacistOrders()` | `GET /api/v1/pharmacist/orders` | Pharmacist fulfillment view |
| `advanceOrderStatus(id, newStatus)`| `POST /api/v1/pharmacist/orders/{id}/advance`| Advance delivery pipeline |
| `getNotificationsList()` | `GET /api/v1/notifications` | Due dose reminder alerts |
| `logDose(doseId, action)` | `POST /api/v1/doses/{id}` | Log Taken / Skipped / Delayed |
| `submitTakeBack(payload)` | `POST /api/v1/take-back` | Submit return request |
| `getTakeBackList()` | `GET /api/v1/take-back` | Customer / partner returns |
| `getCollectionPointsList()` | `GET /api/v1/collection-points` | Chennai collection hubs |
| `advanceTakeBack(id)` | `POST /api/v1/partner/requests/{id}/advance`| Advance 6-step take-back |
| `getImpact()` | `GET /api/v1/impact` | Verified count & badges |
| `getAdminStats()` | `GET /api/v1/admin/stats` | System stats |
| `getAdminOrdersInventory()` | `GET /api/v1/admin/orders-inventory` | Orders + all customer inventory |
| `getAdminUsers()` | `GET /api/v1/admin/users` | User directory |
| `getAdminAuditLog(filters)` | `GET /api/v1/admin/audit-log` | Append-only audit events |
| `getAdminFlaggedEvents()` | `GET /api/v1/admin/flagged-events` | Flagged safety alerts |
| `getAdminReportsCsv()` | `GET /api/v1/admin/reports/summary.csv` | CSV aggregate metrics |

---

### Step A-1 Walkthrough & Verification

1. **Accessing the App:**
   - Navigate to `http://localhost:5173`. If not logged in, you will be redirected to `/login`.
   - By default in mock mode, `Priya Raman` is selected.
2. **Theme and Layout:**
   - Notice the Sage Green (`#3f7d58`) accent, cream background (`#faf7f0`), responsive left sidebar, and sticky top bar.
   - Note the medical disclaimer in the footer on every page.
3. **Role Switching & Route Guards:**
   - Use the top-bar dropdown to switch to **Dr. Meena (Pharmacist)**. The sidebar updates to display "Review queue" and "Orders".
   - Switch to **Admin**. The sidebar displays "Admin Dashboard", "Orders & Inventory", "Users", and "Audit log".
   - Attempting to visit `/admin/dashboard` as a Customer redirects to `/access-denied`.
4. **Language Toggle:**
   - Click the language button (`EN` / `த`) in the top bar to toggle navigation labels between English and Tamil.
5. **Customer Dashboard:**
   - Switch to **Priya Raman** or **Karthik S**.
   - Stat cards display live figures: Orders on the way, Total orders, Prescriptions in review, and Verified contributions (0 for Priya, 9 for Karthik).
   - Quick action shortcuts navigate to the corresponding pages.
6. **Data Reset:**
   - LocalStorage stores mock state. Resetting or switching accounts persists seamlessly with error handling.

---

### Step A-1 Assumptions
1. **Mock Persistence:** LocalStorage is initialized on first load from `seedData.js`. Subsequent interactions mutate the local store.
2. **Language Scope:** The language toggle translates navigation labels as specified in `src/utils/i18n.js`. Clinical content and medicine names remain in standard English/medical terminology.
3. **Theme:** Light theme only is applied per the specification palette. Dark theme is explicitly omitted.

---

### Step A-2: Customer Order Medicines Flow + My Orders

#### Step A-2 Highlights
1. **Single-Page Order Medicines Flow (`/customer/order`):**
   - **Scan:** File validation (JPG/PNG/PDF, max 5 MB). Simulated 2-second scan alternating between P1 (Amoxicillin 500mg, Paracetamol 650mg blank frequency) and P2 (Cetirizine 10mg, Metformin 500mg). Encrypted storage lock notice.
   - **Medicines:** Extracted medicine details with editable frequency, confidence % display, red `Rx` badge for prescription items, and amber `Please confirm` / `Needs clarification` badges when confidence < 80% or frequency is missing. Unmatched catalogue items display amber `Clarification needed` and are not charged. Collapsible "Automated checks (Simulated)" with safety notice. Toggleable OTC add-ons (Paracetamol, Cetirizine, ORS). Subtotal and mandatory pharmacist verification notice. Proceed button sets Rx status to `UNDER_REVIEW`.
   - **Address:** Recipient name, 10-digit phone number, street address, Chennai area selection (`T. Nagar`, `Adyar`, `Anna Nagar`, `Velachery`, `Tambaram`), and 6-digit pincode with inline validation. Retains values when navigating back.
   - **Payment:** Order summary with medicine breakdown, subtotal, ₹30 delivery fee, and total. Estimated delivery: "2-3 hours after pharmacist verification (Simulated)". Method selection (UPI, Credit/Debit card, Net banking, Cash on delivery) with dedicated forms, ~1.5s simulated connecting state, and idempotency key duplicate guard.
   - **Confirmed:** Order ID, total, payment method, reminders disclosure, pharmacist review disclaimer, and direct "Track my order" shortcut.

2. **My Orders Page (`/customer/orders`):**
   - Customer's orders newest first with "Arriving today" (or "Delivered") header.
   - Status message highlighting pharmacist verification when Rx is under review.
   - Amazon-style 4-step delivery tracker (`Ordered`, `Shipped`, `Out for delivery`, `Delivered`) in sage green with checkmarks.
   - Prescribed & ordered items summary, totals, payment method, delivery address, and delivery estimate with "Simulated" tag.
   - Empty state linking back to `/customer/order`.
   - Mock helper buttons to test pharmacist approval and order pipeline advancement.

3. **Safety & Audit Rules Enforced:**
   - Server-side price recomputation ignores any client-sent prices.
   - Order advancement blocks `ORDERED -> SHIPPED` unless linked prescription is `APPROVED`.
   - Audit events recorded: `PRESCRIPTION_SCANNED`, `PRESCRIPTION_CONFIRMED`, `ORDER_PLACED`.

#### Step A-2 Walkthrough
1. Log in or switch role to **Priya Raman (Customer)**.
2. Navigate to **Order Medicines** (`/customer/order`).
3. Click upload area or select a prescription file, then click **Scan & Extract Medicines**.
4. Observe the extracted items (P1 or P2 alternating):
   - Notice Paracetamol has empty frequency and shows amber "Needs clarification".
   - Notice Paracetamol 650mg is unmatched in catalogue and shows amber "Clarification needed".
   - Test editing the frequency field (e.g. `1-0-1`).
   - Expand the **Automated checks (Simulated)** card and review the advisory notice.
   - Click to add an OTC item (e.g. ORS Sachet for ₹8).
5. Click **Proceed to order**.
6. On the **Address** step, enter your street address and 6-digit pincode (phone and name are prefilled). Click **Continue to Payment**.
7. Test the payment methods:
   - Select **UPI** and enter `priya@okhdfcbank`.
   - Switch to **Debit/Credit Card**, **Net Banking**, or **Cash on Delivery**.
   - Click the action button (e.g. **Pay ₹103** or **Confirm order**).
   - Watch the ~1.5 s "Connecting…" state.
8. Upon confirmation, review the order details and click **Track my order**.
9. In **My Orders**, see your new order with the Amazon-style 4-step progress tracker and "Rx Under Review" badge.
10. Test the pharmacist check: Click **Advance Order Status** before approval to see that it blocks shipping; click **Simulate Pharmacist Approve Rx**, then advance the order status smoothly.

---

### Step A-3: Timed Medication Reminders + Take-Back + MediEarth Impact

#### Step A-3 Highlights
1. **Medication Reminders (Notifications Only, NOT a page):**
   - Reminders appear solely as top-right phone-style notification banners (`ReminderBanners.jsx`, `aria-live="polite"`).
   - Card displays: header "MediTime · {time}" with "Simulated" tag, bold "Time for your medicine", medicine name, slot label, and three action buttons: **Taken**, **Skipped**, and **Delayed**.
   - Pressing any button updates the dose log (`DOSE_TAKEN`, `DOSE_SKIPPED`, `DOSE_DELAYED`), dismisses the card, and displays a confirmation toast.
   - Schedules are generated strictly upon order placement from confirmed prescription items using `/src/utils/doseTimes.js`:
     * After lunch: 13:00, Before lunch: 12:00, After breakfast: 09:00, Before breakfast: 07:30, After dinner: 21:00, Before dinner: 19:30, Bedtime / at night: 21:30.
     * Pattern `d-d-d`: 08:00 / 13:00 / 21:00 for each slot with a 1.
     * Thrice a day / TDS: 08:00, 14:00, 20:00. Twice a day / BD: 08:00, 20:00. Once daily: 09:00.
     * Unrecognised or blank timing creates NO reminders. Earlier doses roll to next day.
   - Demo clock in the top bar displays simulated time; the **Next reminder** button jumps the demo clock directly to the next pending dose and fires the banner.
   - Role switching clears banners and re-shows due doses upon returning to Customer.

2. **Take-Back Page (`/customer/takeback`):**
   - 5-step chip flow: `Register` ➔ `Identify` ➔ `Collection method` ➔ `Schedule` ➔ `Track`.
   - **Identified:** Product name, expiry date, quantity, condition, optional notes, plus simulated "Scan packaging" button auto-filling sample details.
   - **Unidentified:** Approximate quantity and optional notes only. Customer is NOT asked or pressured to identify anything. Tagged "Unidentified pharmaceutical waste" everywhere; never auto-rejected.
   - Optional photo upload (JPG/PNG max 5 MB) stored for chain-of-custody without automated identification.
   - Zero re-use policy disclaimer: medicines are never resold or redistributed.
   - **Collection points:** Seeded with 6 Chennai depots. Unidentified requests can only select depots accepting unidentified waste (incompatible points disabled with inline explanation).
   - Two handover methods: Self Drop-Off or Scheduled Courier Pickup.
   - Handover schedule with date (next 7 days) and time slot selection.
   - Reference number generated in incrementing format: `MC-2026-0001`.
   - **6-Step Pipeline Tracker:** `Submitted` ➔ `Accepted` ➔ `Scheduled` ➔ `Collected` ➔ `Handed over` ➔ `Final handling confirmed`.

3. **MediEarth Impact Page (`/customer/impact`):**
   - **Summary cards:** Verified collection events, packages neutralized, and total recorded weight (or "Not measured"). Strictly NO CO2, pollution, or tree-saving claims.
   - **Milestone Progress Bar:** Tracks progress toward the 10-return milestone (`N / 10`).
   - **Badges:** First Step (1), Regular Returner (5), Environmental Champion (10) with locked/unlocked state and unlock instructions.
   - **Contribution History:** Audit table listing all customer returns with reference, date, type, quantity, weight, and Confirmed / Pending badge.
   - **Personalized Celebratory Modal:** Triggered upon `FINAL_HANDLING_CONFIRMED`:
     * 1st: "Your first step towards a cleaner Tamil Nadu! Thank you for responsibly returning unwanted medicines."
     * 10th: "Environmental Champion unlocked! Thank you for completing 10 verified collection contributions."
     * Otherwise: "Your commitment is making a difference! Your medicines have contributed to our responsible collection programme."
   - Seed data: Priya Raman starts with 0 verified contributions; Karthik S starts with 9 (ready to test unlocking milestone 10).

4. **Audit Log Trail:**
   - Appended events: `TAKEBACK_REGISTERED`, `COLLECTION_SCHEDULED`, `DOSE_TAKEN`, `DOSE_SKIPPED`, `DOSE_DELAYED`, and `TAKEBACK_ADVANCE_*`.

#### Step A-3 Walkthrough
1. **Test Timed Reminders:**
   - As **Priya Raman (Customer)**, place an order with Amoxicillin or Cetirizine at `/customer/order`.
   - In the top bar, observe the simulated demo clock. Click **Next reminder**.
   - The top-right phone-style banner card pops up: *"MediTime · 1:00 PM — Time for your medicine"*.
   - Click **Taken**, **Skipped**, or **Delayed** to record the dose and dismiss the banner.
2. **Register an Unidentified Medicine Return:**
   - Navigate to `/customer/takeback`.
   - Select **Unidentified Medicines** and proceed to Identify.
   - Note the explanation stating no identification is required. Enter approximate quantity (e.g. `12 loose tablets`) and attach an optional photo.
   - On the Collection step, select a depot that accepts unidentified waste (e.g. **Apollo Pharmacy T. Nagar**). Notice depots that are "Identified only" are disabled.
   - Select Self Drop-Off or Pickup, choose a schedule slot, and click **Submit Take-Back Request**.
   - Note your reference number (e.g. `MC-2026-0001`) and view the 6-step timeline.
3. **Advance Take-Back & Milestone 10 (Karthik S):**
   - Switch role in the top bar to **Karthik S (Customer)**.
   - Open `/customer/impact`: see Karthik already has **9 / 10** verified contributions and the **First Step** and **Regular Returner** badges unlocked.
   - Register a quick take-back request or use the demo unlock button on the page.
   - As it reaches `FINAL_HANDLING_CONFIRMED`, observe the celebratory popup modal:
     *"Environmental Champion unlocked! Thank you for completing 10 verified collection contributions."*
   - Close the modal and see the 10th contribution badge unlocked on the impact page!


