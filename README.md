# CashFlow — Personal Income & Expense Tracker

CashFlow is a Flutter application backed by a Node.js REST API and an SQLite database. It is prepared for the Software/App Development class evaluation and demonstrates an ERD, Git version history, a modern frontend framework, working REST endpoints, form fields/dropdowns, and server-side pagination.

## Evaluation checklist

| Requirement | Where to demonstrate it |
|---|---|
| ERD | `Cashflow_ERD.pdf`; matching source in `docs/ERD.md` and `docs/ERD.mmd` |
| Git / modern workflow | `.git` history; use small commits and push the repository to GitHub (instructions below) |
| Modern frontend framework | Flutter / Dart app in `lib/` |
| RESTful API | `backend/server.js`; endpoints listed below |
| Multiple text boxes and dropdowns | Amount, Description, Date fields; Type, Category, and Filter dropdowns in the Flutter UI |
| Pagination | API `page`/`limit` parameters and Previous/Next controls in the app; seed data includes 30 transactions |

## Requirements

- Flutter SDK and Dart (Flutter's bundled Dart is fine)
- Node.js 18 or newer and npm

## Run the API first

Open a terminal in the project root:

```bash
cd backend
npm start
```

The backend uses Node.js built-ins and SQLite, so no third-party npm packages or internet download are required. The API listens at `http://localhost:3000`. It creates `backend/cashflow.sqlite` automatically and seeds a demo user, eight categories and 30 sample transactions on the first run. The database file is ignored by Git.

Quick API checks in a second terminal:

```bash
curl http://localhost:3000/api/health
curl 'http://localhost:3000/api/transactions?page=1&limit=10'
curl 'http://localhost:3000/api/categories?type=expense'
```

### REST endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Check that the API is running |
| GET | `/api/categories` | List categories; optional `?type=income` or `?type=expense` |
| GET | `/api/transactions?page=1&limit=10` | Paginated transactions; optional `&type=income` or `&type=expense` |
| POST | `/api/transactions` | Create a transaction |
| PUT | `/api/transactions/:id` | Update a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |

Example POST body:

```json
{
  "type": "expense",
  "amount": 180,
  "description": "Lunch at campus",
  "date": "2026-10-13",
  "category_id": 3
}
```

The list endpoint responds with `data`, `page`, `limit`, `total`, and `totalPages`. Invalid amounts, dates, transaction types and mismatched categories return HTTP 400 with an error message.

## Run the Flutter app

In a second terminal, from the project root:

```bash
flutter pub get
flutter run -d web-server --web-port 8080
```

Keep the API terminal running while you use the app. Then open `http://localhost:8080` in Firefox. This web-server option is useful if Chrome is not installed or Flutter does not detect it.

### Android emulator

An Android emulator reaches the host computer using `10.0.2.2`, not `localhost`:

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api
```

For a physical phone, use the computer's LAN IP address instead, and make sure both devices are on the same network and the firewall permits port 3000.

## Tests and code checks

API tests (from `backend/`):

```bash
npm test
```

Flutter checks (from the project root):

```bash
flutter analyze
flutter test
```

## Git workflow and GitHub

The project contains a local Git repository and commit history. Review it with:

```bash
git log --oneline --decorate --graph -10
git status
```

To publish it, create an **empty** repository on GitHub named `CashFlow` (do not initialize it with a README), then run from the project root:

```bash
git add -A
git commit -m "Complete CashFlow class evaluation features"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/CashFlow.git
git push -u origin main
```

Replace `YOUR-USERNAME` with your GitHub username. If a remote already exists, inspect it with `git remote -v` before adding another. Never commit API secrets, generated build folders, `node_modules`, or the local SQLite database.

## Legacy source note

The original downloaded app source is retained under `legacy/project_original/` for reference, but it is not part of the active Flutter build. The active, self-contained app is `lib/main.dart` plus `lib/project/app_pages/transactions_page.dart`; this avoids compiling old screens that depend on outdated, incompatible packages.

## Database / ERD note

The final ERD has `users`, `categories`, `transactions`, and `budgets`. The API creates these tables with foreign-key constraints. The demo API uses one seeded local demo user; login/authentication is intentionally not part of this class-demo scope. Budget storage is included to match the ERD, while budget CRUD endpoints are not required by the six listed evaluation points.
