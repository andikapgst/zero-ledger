# Zero Ledger

A modern, mobile-first personal finance & zero-based budgeting Progressive Web App (PWA) built with React, Vite, Tailwind CSS, and Firebase.

Zero Ledger helps you track multi-wallet balances (Bank, E-Wallet, Cash, and Investment/Crypto), manage payday-cycle budgets, monitor debts & receivables, and analyze your monthly cashflow and savings rate—all with real-time sync and offline-ready PWA support.

---

## Key Features

- **Dashboard Overview (`HomePage`)**
  - Total balance across all wallets with automatic **USD → IDR** live exchange rate conversion.
  - **Hide Balance** privacy toggle, **Light / Dark Mode** theme toggle, and quick action shortcuts.
  - Dedicated **Total Savings** summary card tracking all savings goals and monthly contributions.
  - **Needs Attention** alerts for over-budget categories and upcoming/overdue receivables.
- **Multi-Wallet & Crypto Holdings (`WalletPage`)**
  - Manage Bank, E-Wallet, Cash, and Investment accounts with custom color accents and primary wallet selection.
  - **Multi-Token Crypto Holdings**: Track multiple token quantities (e.g., `SUI`, `USDT`) per wallet without distorting your IDR/USD net worth.
  - Instant **Inter-Wallet Transfers** with automatic balance updates.
- **Transactions (`TransaksiPage`)**
  - Record **Expense**, **Income**, **Transfer**, **Savings**, and **Debt/Receivable** transactions.
  - Filter by type, search, edit, or delete transactions with real-time wallet balance recalculation.
- **Payday-Cycle Budgeting (`BudgetPage`)**
  - Customizable **Payday Cycle** (e.g., 21st → 20th of the next month) instead of rigid calendar months.
  - **Auto-Carry-Over**: Saved budget caps automatically carry over to the next cycle.
  - Real-time progress bars and over-budget indicators per category.
- **Debts & Receivables (`HutangPage`)**
  - Track money owed and lent with partial/full settlement support and due-date reminders.
- **Financial Analytics (`AnalisisPage`)**
  - Month-over-Month (MoM) income/expense comparison, **Savings Rate** calculation, and category spending breakdowns.
- **Profile & Security (`ProfilePage`)**
  - Google Sign-In authentication, custom display name & compressed avatar upload.
  - **PIN App Lock**, default privacy mode, custom/live USD rate settings, and **CSV Export**.

---

## Tech Stack

- **Frontend:** React 19, React Router 7, Tailwind CSS 3, Lucide React
- **Backend & Auth:** Firebase Authentication (Google) & Cloud Firestore
- **Build & PWA:** Vite 8, `vite-plugin-pwa`, Workbox
- **Linting:** `oxlint`

---

## Getting Started

### Prerequisites

- Node.js 18+ (or 20+ recommended)
- A Firebase project with **Authentication** (Google provider) and **Cloud Firestore** enabled

### Installation

1. **Clone the repository**
   ```bash
   git clone https://github.com/<your-username>/zero-ledger.git
   cd zero-ledger
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   Create a `.env` file in the root directory with your Firebase project credentials:
   ```env
   VITE_FIREBASE_API_KEY=your_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your_project_id
   VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
   VITE_FIREBASE_APP_ID=your_app_id
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server (`--host` enabled) |
| `npm run build` | Build the production bundle & generate PWA service worker |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run `oxlint` across the codebase |

---

## License

This project is private and intended for personal use.
