# CashFlow

CashFlow is a Flutter-based personal finance tracker for recording income and expenses, organizing categories, reviewing reports, and managing daily cash flow.

## Features

- Add, edit, and delete income and expense transactions
- Track amount, category, description, date, and time
- Maintain expense category hierarchies with parent/child groups
- Review reports and spending summaries by category and time period
- View transactions by date in a calendar-style layout
- Store app preferences and category definitions locally
- Maintain a lightweight SQLite-backed local database for user data

## Technologies used

- Flutter
- Dart
- SQLite via `sqflite`
- SharedPreferences for saved categories and settings
- Provider for state management
- Flutter ScreenUtil for responsive UI sizing

## SQLite database structure

The current app schema is implemented in `lib/project/database_management/sqflite_services.dart` and uses SQLite tables for categories and transactions.

### CATEGORY

```sql
CREATE TABLE category (
  category_id INTEGER PRIMARY KEY AUTOINCREMENT,
  category_name TEXT NOT NULL,
  category_type TEXT NOT NULL,
  parent_category_id INTEGER NULL,
  FOREIGN KEY (parent_category_id) REFERENCES category(category_id)
);
```

### INPUT

```sql
CREATE TABLE input (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  category_id INTEGER NOT NULL,
  description TEXT,
  transaction_datetime TEXT NOT NULL,
  FOREIGN KEY (category_id) REFERENCES category(category_id)
);
```

### Relationships

- `CATEGORY` to `INPUT`: one category can be assigned to many transactions (`category_id` foreign key on `INPUT`).
- `CATEGORY` to `CATEGORY`: a parent category can have many child categories using `parent_category_id`.
- The migration logic keeps legacy data safe while upgrading from the earlier single-table schema to this relational model.

## Installation

From the project root:

```bash
git clone <repository-url>
cd mmas-money-tracker-main
flutter pub get
flutter run
```

## Running locally

```bash
flutter doctor
flutter pub get
flutter analyze
flutter test
flutter run
```

## Current testing status

This environment does not currently have Flutter or Dart installed, so local app build and test verification could not be completed here.

The project has been reviewed statically, but `flutter analyze`, `flutter test`, and `flutter run` remain pending on a machine with the Flutter SDK available.

## License

This project is distributed under the repository license included in the project.
