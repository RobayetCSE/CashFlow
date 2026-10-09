# CASHFLOW - DATABASE ERD

This project’s SQLite schema was verified against the app’s active database creation and migration logic in `lib/project/database_management/sqflite_services.dart`.

## Verified database tables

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

## ER diagram

```mermaid
erDiagram
    CATEGORY ||--o{ INPUT : has
    CATEGORY ||--o{ CATEGORY : parent_of

    CATEGORY {
        INTEGER category_id PK "Primary key"
        TEXT category_name "Category name"
        TEXT category_type "Income or expense"
        INTEGER parent_category_id FK "Optional parent category reference"
    }

    INPUT {
        INTEGER id PK "Primary key"
        TEXT type "Income or expense"
        REAL amount "Transaction amount"
        INTEGER category_id FK "Reference to CATEGORY.category_id"
        TEXT description "Optional description"
        TEXT transaction_datetime "Stored transaction date/time"
    }
```

## Relationship summary

1. `CATEGORY` to `INPUT`: one category can be assigned to many transactions.
2. `CATEGORY` to `CATEGORY`: one parent category can have many child categories, and the parent reference is optional.

## Key validation notes

- `category_id` is the foreign key on `INPUT` and references `CATEGORY.category_id`.
- `parent_category_id` is optional and references the same `CATEGORY` table to represent parent/child category hierarchies.
- Input row dates and times are stored as a single `transaction_datetime` value after migration from the older `date` and `time` fields.
- This ERD matches the code in the migration and the final SQLite schema, and it intentionally excludes extra tables or columns that are not implemented in the app.
