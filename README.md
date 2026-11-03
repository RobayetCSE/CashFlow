## ER Diagram

![ER Diagram](docs/ER_Diagram.png)

[Download PDF version](ER%20Diagram.pdf)
## Project Requirements Checklist

| Requirement | Status | Where to find it |
|---|---|---|
| ERD | Implemented and documented | `docs/ERD.md`, `docs/ERD.drawio` |
| Git / workflow | GitHub repository with commit history | [Commit history](https://github.com/RobayetCSE/CashFlow/commits/main) |
| Modern frontend framework | Flutter app is active | `lib/` |
| RESTful API | Node.js API is active and tested | `backend/server.js`, `docs/API.md` |
| Multiple text boxes and dropdowns | Implemented in the dashboard | `lib/project/app_pages/transactions_page.dart` |
| Pagination | Implemented server-side and wired to the UI | `backend/server.js`, `transactions_page.dart` |
# CashFlow — Personal Income & Expense Tracker

CashFlow is a university project that uses Flutter for the frontend and a Node.js + SQLite API for the backend. The project demonstrates an ERD, real Git history, a modern frontend, working REST endpoints, multiple form controls, and server-side pagination.

## Six grading requirements

| Requirement | Status |
|---|---|
| ERD | Implemented and documented |
| Git / workflow | Real local Git repository with commit history |
| Modern frontend framework | Flutter app is active |
| RESTful API | Node.js API is active and tested |
| Multiple text boxes and dropdowns | Implemented in the dashboard |
| Pagination | Implemented server-side and wired to the UI |

## Technology stack

- Flutter + Dart
- Node.js + SQLite
- HTTP communication between frontend and backend

## Project structure

```text
CashFlow/
├── backend/
│   ├── server.js
│   ├── server.test.js
│   ├── package.json
│   └── cashflow.sqlite (created automatically)
├── docs/
│   ├── API.md
│   ├── DEMO_CHECKLIST.md
│   ├── ERD.md
│   ├── ERD.mmd
│   └── PROJECT_AUDIT.md
├── lib/
│   ├── main.dart
│   └── project/app_pages/transactions_page.dart
├── test/
│   └── widget_test.dart
├── .gitignore
├── analysis_options.yaml
├── Cashflow_ERD.pdf
├── pubspec.yaml
├── README.md
└── legacy/ (reference only; not the active app)
```

## Active app entry point

- `lib/main.dart` is the active Flutter entry point.
- `lib/project/app_pages/transactions_page.dart` contains the real dashboard.

## Database schema and ERD

The real schema created by `backend/server.js` is:

- `users(user_id PK, username UNIQUE, email UNIQUE, password_hash, created_at)`
- `categories(category_id PK, user_id FK, name, type, icon)`
- `transactions(transaction_id PK, user_id FK, category_id FK, type, amount, description, date, time)`
- `budgets(budget_id PK, user_id FK, category_id FK, limit_amount, month)`

The ERD is documented in:

- `docs/ERD.md`
- `docs/ERD.mmd`
- `Cashflow_ERD.pdf`

## API endpoints

Base URL:

```text
http://localhost:3000/api
```

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | API health check |
| GET | `/api/categories` | List categories |
| GET | `/api/transactions` | Paginated list with optional `page`, `limit`, `type`, `category_id` |
| POST | `/api/transactions` | Create a transaction |
| PUT | `/api/transactions/:id` | Update a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |

See `docs/API.md` for full request and response examples.

## Prerequisites

- Flutter SDK installed
- Node.js 18+ installed
- npm available

## Backend setup and launch

```bash
cd /home/ronok/lab/CashFlow/backend
npm install
npm start
```

The API starts on `http://localhost:3000` and creates its SQLite file automatically if it does not exist.

## Flutter setup and launch

```bash
cd /home/ronok/lab/CashFlow
flutter pub get
flutter run -d web-server --web-port 8080
```

Then open `http://localhost:8080`.

If the backend is on another machine or emulator, pass the API base URL explicitly:

```bash
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api
```

## Testing commands

Backend tests:

```bash
cd /home/ronok/lab/CashFlow/backend
npm test
```

Flutter validation:

```bash
cd /home/ronok/lab/CashFlow
flutter analyze
flutter test
```

## Git workflow

Check the repository state:

```bash
git status
git log --oneline --graph --all
git remote -v
```

To publish later:

```bash
git add -A
git commit -m "feat: finalize CashFlow demo project"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/CashFlow.git
git push -u origin main
```

Do not add a fake remote URL. This repository currently has local history but no GitHub remote.

## Demo instructions

1. Start the backend.
2. Start the Flutter app.
3. Show the form with amount, description, date, transaction type, and category.
4. Add or edit a transaction.
5. Use the filter dropdown and page controls.
6. Show that the totals update from the API data.
7. Explain the ERD and table relationships.

## Known limitations

- No real authentication or user login is implemented.
- This is a single-user demo app for the classroom requirement.
- The API stores the database locally and does not require cloud services.
- The legacy project remains under `legacy/` for historical reference, not active use.
