# CashFlow — Entity Relationship Diagram (ERD)

The final ERD is [`../Cashflow_ERD.pdf`](../Cashflow_ERD.pdf). This is the schema implemented by the REST API in `backend/server.js`.

## Tables

- **users** (`user_id` PK): username, email, password hash placeholder, created timestamp.
- **categories** (`category_id` PK, `user_id` FK): category name, income/expense type and icon.
- **transactions** (`transaction_id` PK, `user_id` FK, `category_id` FK): type, amount, description, date and time.
- **budgets** (`budget_id` PK, `user_id` FK, `category_id` FK): spending limit and month.

## Relationships

- One user owns many categories.
- One user owns many transactions.
- One user owns many budgets.
- One category can be referenced by many transactions and budgets.

## Mermaid source

```mermaid
erDiagram
    USERS ||--o{ CATEGORIES : owns
    USERS ||--o{ TRANSACTIONS : records
    USERS ||--o{ BUDGETS : sets
    CATEGORIES ||--o{ TRANSACTIONS : classifies
    CATEGORIES ||--o{ BUDGETS : limits

    USERS {
      INTEGER user_id PK
      TEXT username UK
      TEXT email UK
      TEXT password_hash
      DATETIME created_at
    }
    CATEGORIES {
      INTEGER category_id PK
      INTEGER user_id FK
      TEXT name
      TEXT type
      TEXT icon
    }
    TRANSACTIONS {
      INTEGER transaction_id PK
      INTEGER user_id FK
      INTEGER category_id FK
      TEXT type
      REAL amount
      TEXT description
      DATE date
      TEXT time
    }
    BUDGETS {
      INTEGER budget_id PK
      INTEGER user_id FK
      INTEGER category_id FK
      REAL limit_amount
      TEXT month
    }
```

The API seeds demo categories and 30 sample transactions on first run so pagination is visible immediately. The `budgets` table is present in the schema for ERD consistency; budget endpoints are outside the required class-demo scope.
