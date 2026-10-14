# CashFlow — Entity Relationship Diagram

## Project and purpose

This ERD reflects the actual SQLite schema created by the backend in `backend/server.js` and the local database at `backend/cashflow.sqlite`.

The CashFlow application stores a single-user personal finance dataset with these core concepts:

- an application user
- categories for income and expense entries
- transactions that belong to a user and a category
- monthly budgets tied to a user and category

This database is the authoritative schema for the project and is the one represented below. The API may join tables and return derived fields such as `category_name` in JSON responses, but those fields are not separate stored database columns in the `transactions` table.

## Database inspected

- Backend initialization: `backend/server.js`
- Local database file: `backend/cashflow.sqlite`
- SQLite schema observed from `sqlite_master`

## Actual schema summary

| Table | Purpose | Key notes |
|---|---|---|
| `users` | Stores the application user account record | PK: `user_id`; UNIQUE: `username`, `email` |
| `categories` | Stores income/expense categories | FK to `users`; types restricted to `income` or `expense` |
| `transactions` | Stores income/expense entries | FK to `users` and `categories`; amount must be > 0 |
| `budgets` | Stores monthly category budget limits | FK to `users` and `categories`; limit must be > 0 |

## Table-by-table schema

### `users`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `user_id` | INTEGER | PK, AUTOINCREMENT | Surrogate key |
| `username` | TEXT | NOT NULL, UNIQUE | Required login/display name |
| `email` | TEXT | NOT NULL, UNIQUE | Required email |
| `password_hash` | TEXT | NOT NULL, DEFAULT `'demo-only'` | Placeholder; not an actual secure auth implementation |
| `created_at` | TEXT | NOT NULL, DEFAULT `CURRENT_TIMESTAMP` | SQLite timestamp |

### `categories`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `category_id` | INTEGER | PK, AUTOINCREMENT | Surrogate key |
| `user_id` | INTEGER | NOT NULL, FK to `users.user_id` | Each category belongs to one user |
| `name` | TEXT | NOT NULL | Category label such as Salary, Food |
| `type` | TEXT | NOT NULL, CHECK `type IN ('income','expense')` | Determines whether the category is income or expense |
| `icon` | TEXT | NOT NULL, DEFAULT `'category'` | UI icon identifier |

### `transactions`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `transaction_id` | INTEGER | PK, AUTOINCREMENT | Surrogate key |
| `user_id` | INTEGER | NOT NULL, FK to `users.user_id` | Each transaction belongs to one user |
| `category_id` | INTEGER | NOT NULL, FK to `categories.category_id` | Each transaction is categorized |
| `type` | TEXT | NOT NULL, CHECK `type IN ('income','expense')` | Must match the category type |
| `amount` | REAL | NOT NULL, CHECK `amount > 0` | Positive monetary amount |
| `description` | TEXT | NOT NULL, DEFAULT `''` | User-facing note |
| `date` | TEXT | NOT NULL | Stored as `YYYY-MM-DD` |
| `time` | TEXT | NOT NULL, DEFAULT `'12:00'` | Stored as time string |

### `budgets`

| Column | Type | Constraints | Notes |
|---|---|---|---|
| `budget_id` | INTEGER | PK, AUTOINCREMENT | Surrogate key |
| `user_id` | INTEGER | NOT NULL, FK to `users.user_id` | Budget assigned to a user |
| `category_id` | INTEGER | NOT NULL, FK to `categories.category_id` | Budget applies to one category |
| `limit_amount` | REAL | NOT NULL, CHECK `limit_amount > 0` | Monthly limit for the category |
| `month` | TEXT | NOT NULL | Budget month label, example `2026-10` |

## Primary and foreign keys

- `users.user_id` is the PK for the users table.
- `categories.category_id` is the PK for the categories table.
- `transactions.transaction_id` is the PK for the transactions table.
- `budgets.budget_id` is the PK for the budgets table.

Foreign keys:

- `categories.user_id` → `users.user_id`
- `transactions.user_id` → `users.user_id`
- `transactions.category_id` → `categories.category_id`
- `budgets.user_id` → `users.user_id`
- `budgets.category_id` → `categories.category_id`

Foreign key enforcement is enabled with `PRAGMA foreign_keys = ON;` in the backend.

## Relationship cardinality

1. `users` to `categories`: 1:N
   - One user may own many categories.
   - One category belongs to one user.

2. `users` to `transactions`: 1:N
   - One user may record many transactions.
   - One transaction belongs to one user.

3. `categories` to `transactions`: 1:N
   - One category may be used by many transactions.
   - One transaction belongs to one category.

4. `users` to `budgets`: 1:N
   - One user may define many monthly budget limits.
   - One budget belongs to one user.

5. `categories` to `budgets`: 1:N
   - One category may have many monthly budget rows.
   - One budget belongs to one category.

There is no many-to-many relationship in the current database design. The API may expose joined data such as `category_name`, but the underlying schema stores the relationship through `category_id` rather than a junction table.

## Business rules and constraints

- A transaction must use a valid category.
- The category type must match the transaction type.
- `amount` must be positive.
- `type` is limited to `income` or `expense`.
- `date` is expected in `YYYY-MM-DD` format.
- `categories.type` is limited to `income` or `expense`.
- `budgets.limit_amount` must be positive.
- Deletion behavior: `ON DELETE CASCADE` is used for `user_id` relationships, so removing a user deletes that user's categories, transactions, and budgets.

## Important note about API-derived fields

The API returns fields such as `category_name` in JSON responses. For example:

- `transactions` query joins to `categories` and selects `c.name AS category_name`
- `category_name` is not a column in the `transactions` table itself
- `category_name` is therefore represented in the ERD as a derived/lookup attribute only in API documentation, not as a stored database field

## Draw.io file

The editable draw.io file for the ERD is:

- `docs/ERD.drawio`

Open it in diagrams.net or app.diagrams.net and import the XML directly.

## Notes and inconsistencies

- Older documentation may describe a more generic or more elaborate ERD than the actual code implements.
- The current application does not contain a separate authentication table beyond the simple `users` table seeded in the backend.
- The schema is intentionally simple and matches the implemented app rather than a generalized enterprise model.
- The ERD intentionally excludes any imagined tables, tables not created by the application, or authentication features not present in the actual code.
