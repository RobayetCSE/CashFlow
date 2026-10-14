# API Documentation

The CashFlow REST API is implemented in `backend/server.js` and runs on SQLite.

Base URL:

```text
http://localhost:3000/api
```

## Health

### GET /api/health

Checks whether the API is running.

Response 200:

```json
{
  "status": "ok",
  "service": "CashFlow API"
}
```

## Categories

### GET /api/categories

Optional query parameter:

- `type=income`
- `type=expense`

Example:

```bash
curl "http://localhost:3000/api/categories?type=expense"
```

Response 200:

```json
{
  "data": [
    {
      "category_id": 3,
      "category_name": "Food",
      "type": "expense",
      "icon": "restaurant"
    }
  ]
}
```

## Transactions

### GET /api/transactions

Query parameters:

- `page` (default 1, minimum 1)
- `limit` (default 10, max 100)
- `type=income|expense` (optional)
- `category_id=<number>` (optional)

Example:

```bash
curl "http://localhost:3000/api/transactions?page=1&limit=10&type=expense"
```

Response 200:

```json
{
  "data": [
    {
      "transaction_id": 31,
      "user_id": 1,
      "category_id": 3,
      "category_name": "Food",
      "type": "expense",
      "amount": 180,
      "description": "Lunch at campus",
      "date": "2026-10-13",
      "time": "12:00"
    }
  ],
  "page": 1,
  "limit": 10,
  "total": 28,
  "totalPages": 3
}
```

### POST /api/transactions

Create a new transaction. Required fields:

- `type` (`income` or `expense`)
- `amount` (positive number)
- `description` (non-empty string)
- `date` (format `YYYY-MM-DD`)
- `category_id` (valid category for the selected type)

Example request:

```bash
curl -X POST http://localhost:3000/api/transactions \
  -H "Content-Type: application/json" \
  -d '{
    "type": "expense",
    "amount": 180,
    "description": "Lunch at campus",
    "date": "2026-10-13",
    "category_id": 3
  }'
```

Response 201:

```json
{
  "data": {
    "transaction_id": 32,
    "user_id": 1,
    "category_id": 3,
    "category_name": "Food",
    "type": "expense",
    "amount": 180,
    "description": "Lunch at campus",
    "date": "2026-10-13",
    "time": "12:00"
  }
}
```

### PUT /api/transactions/:id

Update an existing transaction. Partial updates are supported.

Example:

```bash
curl -X PUT http://localhost:3000/api/transactions/32 \
  -H "Content-Type: application/json" \
  -d '{
    "amount": 210,
    "description": "Updated lunch"
  }'
```

Response 200:

```json
{
  "data": {
    "transaction_id": 32,
    "user_id": 1,
    "category_id": 3,
    "category_name": "Food",
    "type": "expense",
    "amount": 210,
    "description": "Updated lunch",
    "date": "2026-10-13",
    "time": "12:00"
  }
}
```

### DELETE /api/transactions/:id

Delete an existing transaction.

Example:

```bash
curl -X DELETE http://localhost:3000/api/transactions/32
```

Response 200:

```json
{
  "message": "Transaction deleted",
  "transaction_id": 32
}
```

## Error responses

Typical error responses use HTTP 400, 404, or 500 with JSON payloads:

```json
{
  "error": "category type must match transaction type"
}
```

Common validation failures:

- invalid type
- invalid amount
- missing description
- invalid date format
- invalid or mismatched category
- invalid page/limit values
- nonexistent transaction ID
