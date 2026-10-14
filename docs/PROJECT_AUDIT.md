# Project Audit

This audit reflects the actual files in the current workspace as of October 13, 2026.

| Requirement | Current state | Evidence | Problem | Fix | Verification result |
|---|---|---|---|---|---|
| ERD | Implemented and aligned with actual database | `backend/server.js` creates `users`, `categories`, `transactions`, and `budgets`; `docs/ERD.md` and `docs/ERD.mmd` match | Earlier docs were generic and needed alignment with the actual schema | Updated schema documentation and ERD source to match the code | Verified by code inspection and schema review |
| Git workflow / repo history | Local Git repository with real commit history exists | `git log --oneline --graph --all` shows multiple commits on `master` | No GitHub remote is configured yet | Keep local history and provide publish commands in documentation | Verified locally |
| Modern frontend framework | Flutter app is active and uses Material 3 | `lib/main.dart` boots `CashFlowApp`; `lib/project/app_pages/transactions_page.dart` is the live dashboard | Legacy screens remain under `legacy/` but are not active | Kept legacy code for reference; app entry point is clear and active | `flutter analyze` and `flutter test` pass |
| RESTful API | Working Node.js + SQLite API exists | `backend/server.js` and `backend/server.test.js`; endpoints under `/api` | Required validation and pagination needed hardening | Improved validation, added filter/pagination safety, kept SQLite database local | Backend tests pass (`npm test`) |
| Multiple text boxes and dropdowns | Fully implemented | Flutter form includes amount, description, date, transaction type, category, and filter dropdown | The app previously had no reliable edit flow and some dropdown compatibility issues | Added edit flow and replaced deprecated dropdown usage | Verified in Flutter widget test and live UI design |
| Pagination | Server-side pagination implemented and connected to UI | `GET /api/transactions?page=1&limit=10` plus page controls in `TransactionsPage` | Combined filtering and page sizing needed query fixes | Fixed SQL predicate generation for `type` + `category_id` filtering | Verified by backend tests and UI state tracking |

## Active app entry point

- `lib/main.dart` is the active Flutter entry point.
- `TransactionsPage` in `lib/project/app_pages/transactions_page.dart` is the live dashboard used by the app.

## Active database schema

The actual schema created by `backend/server.js` is:

- `users(user_id PK, username UNIQUE, email UNIQUE, password_hash, created_at)`
- `categories(category_id PK, user_id FK, name, type, icon)`
- `transactions(transaction_id PK, user_id FK, category_id FK, type, amount, description, date, time)`
- `budgets(budget_id PK, user_id FK, category_id FK, limit_amount, month)`

## Active API implementation

The real backend is `backend/server.js` and supports:

- `GET /api/health`
- `GET /api/categories`
- `GET /api/transactions?page=1&limit=10`
- `POST /api/transactions`
- `PUT /api/transactions/:id`
- `DELETE /api/transactions/:id`

## Frontend/backend communication check

The Flutter app calls `http://localhost:3000/api` by default and uses the REST API to load categories and transactions. The app is ready for local demonstration when the Node.js backend is running.

## Notes

- No GitHub remote exists at the moment; the repository is ready to publish but was intentionally not given a fake URL.
- No authentication system is implemented; it is not required for the grading criteria and would be extra scope beyond the current app.
- Demo database data is seeded locally in `backend/cashflow.sqlite` on first run and is ignored by Git.
