# Fintech Console (`fintech-ui`)

Minimal React + TypeScript + Vite + shadcn/ui frontend for both Spring Boot services:

- **Expense Tracker (`01-junior-expense-tracker`, port `8081`)**: Account CRUD, expense recording, and category filtering via `/expense-api`.
- **Wallet Engine (`02-mid-sde2-fintech-wallet`, port `8082`)**: Query strategy comparison (`JOIN_FETCH`, `ENTITY_GRAPH`, `N_PLUS_ONE_NAIVE`), optimistic daily limit updates, pessimistic transfers, and runtime pool diagnostics via `/wallet-api`.

## Run

```bash
cd ~/dev/fintech-ui
npm install
npm run dev
```

Open `http://localhost:5173`.

- In `no-auth`, leave auth empty.
- In `test-auth`, paste `test-perf-token` and click **Apply**.
- In `auth` (Google OAuth2), set `VITE_GOOGLE_CLIENT_ID` at build/dev time to render the **Sign in with Google** button (returns a Google ID token sent as `Authorization: Bearer <token>`).
- Override proxy paths if deploying separately via `VITE_EXPENSE_API_BASE_URL`, `VITE_WALLET_API_BASE_URL`, and `VITE_GOOGLE_CLIENT_ID`.
