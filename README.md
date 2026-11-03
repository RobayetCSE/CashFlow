# CashFlow — Personal Income & Expense Tracker

CashFlow is a personal income and expense tracking application developed as a university project. It uses Flutter and Dart for the frontend and Node.js with SQLite for the backend.

The application allows users to register, log in, and manage their personal income and expenses through a RESTful API secured with JWT authentication.

## Features

- User registration and login
- JWT-based authentication
- User-specific categories and transactions
- Add, view, edit, and delete transactions
- Income and expense management
- Category-based filtering
- Transaction type filtering
- Server-side pagination
- Dashboard with financial summaries
- SQLite database
- Entity Relationship Diagram (ERD)

## Project Requirements Checklist

| Requirement | Implementation | Status |
|---|---|---|
| ERD | Database entities and relationships documented | Complete |
| Git / GitHub | Git repository with commit history | Complete |
| Modern frontend | Flutter and Dart | Complete |
| RESTful API | Node.js backend | Complete |
| Text boxes and dropdowns | Transaction forms and category selection | Complete |
| Pagination | Server-side pagination integrated with frontend | Complete |

## Technology Stack

### Frontend
- Flutter
- Dart
- HTTP package

### Backend
- Node.js
- SQLite
- REST API
- JSON Web Token (JWT)
- bcrypt password hashing

## Project Structure

```text
CashFlow/
├── backend/
│   ├── server.js
│   ├── server.test.js
│   ├── package.json
│   ├── package-lock.json
│   └── cashflow.sqlite
│
├── docs/
│   ├── API.md
│   ├── DEMO_CHECKLIST.md
│   ├── ERD.md
│   ├── ERD.mmd
│   ├── ERD.drawio
│   └── PROJECT_AUDIT.md
│
├── lib/
│   ├── main.dart
│   └── project/
│       ├── app_pages/
│       │   ├── auth_page.dart
│       │   └── transactions_page.dart
│       └── app_services/
│           └── auth_service.dart
│
├── test/
├── android/
├── linux/
├── web/
├── ios/
├── README.md
└── pubspec.yaml
```

## Database Schema

The application uses SQLite.

The main database tables are:

### 1. Users
Stores registered user information.

- user_id (Primary Key)
- username (Unique)
- email (Unique)
- password_hash
- created_at

### 2. Categories
Stores income and expense categories belonging to users.

- category_id (Primary Key)
- user_id (Foreign Key)
- name
- type
- icon

### 3. Transactions
Stores users' income and expense records.

- transaction_id (Primary Key)
- user_id (Foreign Key)
- category_id (Foreign Key)
- type
- amount
- description
- date
- time

### 4. Budgets
Stores budget information.

- budget_id (Primary Key)
- user_id (Foreign Key)
- category_id (Foreign Key)
- limit_amount
- month

## Entity Relationship Diagram

The ERD illustrates the relationships between Users, Categories, Transactions, and Budgets.

![CashFlow ER Diagram](docs/ER_Diagram.png)

[View ER Diagram PDF](ER%20Diagram.pdf)

## REST API Documentation

Base URL:

```text
http://localhost:3000/api
```

### Authentication Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Authenticate a user |
| GET | `/api/auth/check-username` | Check username availability |
| GET | `/api/auth/me` | Verify authentication and retrieve user information |

### Category Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/categories` | Retrieve user categories |

### Transaction Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/transactions` | Retrieve paginated transactions |
| POST | `/api/transactions` | Create a transaction |
| PUT | `/api/transactions/:id` | Update a transaction |
| DELETE | `/api/transactions/:id` | Delete a transaction |

### Transaction Filtering and Pagination

The transaction endpoint supports:

- `page` — Page number
- `limit` — Number of records per page
- `type` — Filter by income or expense
- `category_id` — Filter by category

Example:

```text
GET /api/transactions?page=1&limit=10
```

Protected endpoints require a JWT access token in the Authorization header:

```text
Authorization: Bearer YOUR_TOKEN
```

See `docs/API.md` for additional API documentation.

## Installation and Setup

### Prerequisites

- Flutter SDK
- Dart SDK
- Node.js 18 or later
- npm
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/RobayetCSE/CashFlow.git
cd CashFlow
```

### 2. Start the Backend

Open a terminal:

```bash
cd backend
npm install
npm start
```

The backend server starts at:

```text
http://localhost:3000
```

The SQLite database is initialized by the backend.

### 3. Start the Flutter Application

Open another terminal:

```bash
cd CashFlow
flutter pub get
flutter run -d linux
```

For the Linux desktop application, the backend API base URL defaults to:

```text
http://localhost:3000/api
```

For Android Emulator, use:

```text
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api
```

## Testing and Validation

### Backend Tests

```bash
cd backend
npm test
```

### Flutter Analysis

```bash
flutter analyze
```

### Flutter Tests

```bash
flutter test
```

## Git and GitHub Workflow

The project uses Git for version control and GitHub for remote repository hosting.

Repository:

https://github.com/RobayetCSE/CashFlow

Useful Git commands:

```bash
git status
git log --oneline --graph --all
git remote -v
```

To publish future changes:

```bash
git add .
git commit -m "Describe your changes"
git push origin main
```

## Demo Instructions

1. Start the Node.js backend.
2. Launch the Flutter application.
3. Register a new account.
4. Log in using the registered account.
5. Add an income transaction.
6. Add an expense transaction.
7. Edit an existing transaction.
8. Delete a transaction.
9. Demonstrate transaction filtering.
10. Demonstrate pagination.
11. Explain the database schema and ERD.

## Known Project Scope

- The application uses a local SQLite database.
- Authentication uses JWT tokens.
- The backend and frontend communicate through HTTP requests.
- The legacy project is retained for reference and is not the active application.

## Developer

**Robayet Hossen Ranak**

GitHub: https://github.com/RobayetCSE

---

**CashFlow — Track Your Money, Manage Your Future.**
