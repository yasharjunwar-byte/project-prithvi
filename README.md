# PROJECT PRITHVI — Pollution Control & Smart Waste Management Dashboard 🌍🌱

An end-to-end full-stack environmental pollution control and digital waste management platform connecting ordinary citizens, students, school teachers, municipal corporations, agricultural waste collectors, and authorized e-waste recyclers.

---

## 🚀 Quick Start Instructions

### 1. Launch Server
Double-click `start_prithvi.bat` or run:
```bash
npm start
```
The server will boot on `http://localhost:5000` (or the port defined by `PORT`).

### Netlify Deployment

Netlify publishes the existing HTML, CSS, and JavaScript in `public/` directly; there is no frontend build command. The project uses npm and Node.js 24. Netlify Server runs the Express API, Netlify Database stores dashboard records, and Netlify Blobs stores uploads. Netlify applies the included database migration at deploy time.

The hosted database starts with the repository's public site content and catalog, not the local account records or activity history. On the first production startup, `PRITHVI_ADMIN_PASSWORD` provisions the repository owner's administrator login. The hosted app does not use the repository's sample credentials or the local demo password reset, which returns verification codes to the browser. Hosted users should contact an administrator for password resets.

### 2. Run Automated Verification Tests
```bash
npm test
```
Executes 15 comprehensive automated end-to-end test cases covering authentication, routing, collection lifecycle, weigh-in verification, store redemption, school competition scoring, tie-breaking, and admin settings.

---

## 👥 Pre-Configured Test Accounts (Demo Mode)

A dedicated **Quick Switcher Bar** is pinned to the top of the interface so you can switch between all 4 roles with a single click. Alternatively, you can log in manually using the credentials below:

| Role | Name | Email Identifier | Mobile Identifier | Default Password |
|---|---|---|---|---|
| **Citizen / Resident** | Aarav Sharma | `citizen@prithvi.org` | `9876543210` | `Prithvi@2026` |
| **Collection Authority** | Rajesh Verma (IMC Officer) | `authority@prithvi.org` | `9893012345` | `Prithvi@2026` |
| **School Teacher** | Sunita Deshmukh (KV No. 1) | `school@prithvi.org` | `9425098765` | `Prithvi@2026` |
| **Master Administrator** | Dr. Vikram Seth | `admin@prithvi.org` | `9826011223` | `Prithvi@2026` |

---

## 🌟 Key Platform Modules & Workflows

### 1. User Authentication System
- **Registration**: Full Name, Email Address, 10-Digit Mobile Number, Password, Confirm Password, Residential Address, City, 6-Digit PIN Code.
- **Login Options**: Supports login via **Email Address OR Mobile Number**.
- **Password Controls**: Eye toggle for visibility, Forgot Password verification code workflow.
- **Security & Integrity**: Passwords hashed with `bcryptjs`. Prevention of duplicate accounts by enforcing email and phone uniqueness. Automatic +20 XP awarded upon registration.

### 2. Citizen Dashboard & Sidebar Navigation
Sidebar includes all 11 core navigation sections:
1. **Overview**: Welcome banner, points balance, XP level, total verified waste, recent requests, credibility gauge.
2. **Submit Waste**: Category selector, waste type, quantity, address, PIN code, photo upload, preferred date.
3. **My Waste Requests**: Real-time status tracking with color-coded badges (`Submitted`, `Accepted`, `Collection Scheduled`, `Collected`, `Verified`, `Rejected`).
4. **Reward Points**: Balance ledger and transactional credit/debit records.
5. **Experience Points (XP)**: Credibility level tracking (New, Active, Trusted, Eco Champion) and milestone history.
6. **Rewards Store**: Sustainable eco-essentials catalogue with atomic point redemption and order tracking.
7. **Leaderboard**: Filterable (Weekly, Monthly, All Time) ranking of top contributors with masked public names for privacy.
8. **Environmental Impact**: 100% verified non-fabricated metrics and Canvas charts.
9. **My Profile**: Update personal and pickup contact details.
10. **Settings**: Dark/Light mode theme controls and integration status.
11. **Logout**: Secure session termination.

### 3. Waste Categorization & Intelligent Auto-Routing
- **Category 1: Non-Agricultural Waste** (`10 pts/kg`): Household dry recyclables, plastic packaging, cardboard, glass, scrap metal $\rightarrow$ Auto-routed to **Indore Municipal Corporation (Swachh Indore Wing)**.
- **Category 2: Agricultural Waste** (`8 pts/kg`): Crop residues (stubble/parali), farm foliage, organic farm by-products $\rightarrow$ Auto-routed to **MP Krishi Bio-Energy & Agricultural Aggregators** (diverted from open-field burning).
- **Category 3: E-Waste** (`50 pts/kg`): Laptops, phones, hazardous lithium batteries, electronic boards $\rightarrow$ Auto-routed to **EcoRecycle CPCB-Authorised Recycler**.

### 4. Collection Authority Dashboard & Real Verification Workflow
- Authorities review incoming requests filtered by category, status, and PIN.
- Actions: **Accept**, **Reject** (with reason), **Schedule Pickup** (assigning vehicle/date), **Mark Collected**.
- **Certified Weighing & Verification**: Points are **never** credited upon submission. Authorities conduct a certified scale weighing, assign a quality/segregation grade ($A+, A, B$), provide notes/receipt, and finalize status as `Verified`.
- Upon verification:
  - System calculates points based on active conversion rates and credits the citizen account.
  - Awards authentic Experience Points (XP) (+30 XP first collection, +10 XP subsequent, +5 XP categorization bonus, +15 XP consistency bonus).

### 5. School Pollution Control Challenge (Vidyalaya Module)
Designed for Vidyalaya student teams participating in monthly competitions:
- **4 Student Teams**:
  - `Team A`: Green Guardians (Tree plantation, watering, canopy expansion)
  - `Team B`: Dust Busters (Classroom damp mopping, dusty patch mulching)
  - `Team C`: Waste Management Team (3-bin segregation, canteen composting)
  - `Team D`: Smoke Prevention Team (Anti-burning boundary patrol, leaf redirect)
- **Automatic 4-Week Monthly Rotation**:
  - Week 1: Team A $\rightarrow$ Task 1, Team B $\rightarrow$ Task 2, Team C $\rightarrow$ Task 3, Team D $\rightarrow$ Task 4
  - Week 2: Team A $\rightarrow$ Task 2, Team B $\rightarrow$ Task 3, Team C $\rightarrow$ Task 4, Team D $\rightarrow$ Task 1
  - Week 3: Team A $\rightarrow$ Task 3, Team B $\rightarrow$ Task 4, Team C $\rightarrow$ Task 1, Team D $\rightarrow$ Task 2
  - Week 4: Team A $\rightarrow$ Task 4, Team B $\rightarrow$ Task 1, Team C $\rightarrow$ Task 2, Team D $\rightarrow$ Task 3
- **5-Criteria Weekly Teacher Scoring (Max 100 pts/week)**:
  1. Task Completion (30 pts)
  2. Environmental Impact (30 pts)
  3. Regularity and Consistency (15 pts)
  4. Student Participation (15 pts)
  5. Documentation & Evidence (10 pts)
- **Monthly Champion Determination (Max 400 pts)**:
  - Evaluates cumulative points across all 4 weeks.
  - **Tie-Breaking Rule**: Evaluated by highest cumulative Environmental Impact score, followed by Task Completion score.
  - **Monthly Champion Certificate**: High-resolution, seal-stamped, printable/viewable certificate.
  - Prize record for stationery, hampers, and eco-trophies.

### 6. Rewards Store
Features sustainable daily-use essentials:
- Eco-Friendly Recycled Notebooks (Pack of 3) — `50 pts`
- Plantable Seed Pencils & Pens Set (10 Pcs) — `35 pts`
- Stainless Steel Insulated Flask (750ml) — `120 pts`
- Heavy-Duty Organic Jute Bags (Set of 2) — `40 pts`
- Bamboo Household Essentials Kit — `60 pts`
- Home Bio-Composter Aerated Bin (15L) — `200 pts`
- Native Medicinal Sapling Kit — `45 pts`

### 7. Administrator Master Panel
Centralized administration console:
- User account management (role switching between Citizen, Authority, School, and Admin; account suspension/activation).
- Authority registration and PIN code coverage configuration.
- Dynamic reward point conversion rates and XP allocation rules.
- Complete platform audit trail tracking actor, action, timestamp, and IP address.
- Broadcast announcements system.

---

## 💻 Tech Stack
- **Backend**: Node.js, Express 5, Multer (file handling), Bcryptjs, JSONWebToken, Native Node Crypto.
- **Database**: Pure JavaScript file-persisted relational JSON store (`data/prithvi_db.json`) with atomic temporary writes.
- **Frontend**: Responsive Vanilla HTML5, Modern CSS3 with CSS Custom Properties, Canvas Chart Rendering, Mobile Drawer Navigation, Dark & Light Mode Theme Support.
- **Testing**: Native Node.js HTTP assertion test runner (`tests/test_all.js`).
