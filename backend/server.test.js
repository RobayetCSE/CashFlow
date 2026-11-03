const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApiServer } = require('./server');

let server;
let base;
let tempDir;
let token;
let userId;
let incomeCategoryId;
let expenseCategoryId;

function authHeaders(extra = {}) {
  return {
    Authorization: `Bearer ${token}`,
    ...extra,
  };
}

test.before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cashflow-api-test-'));
  server = createApiServer(path.join(tempDir, 'test.sqlite'));
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;

  const registration = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'testuser',
      email: 'testuser@example.com',
      password: 'testpass123',
    }),
  });

  assert.equal(registration.status, 201);
  const registeredUser = await registration.json();
  userId = registeredUser.user.user_id;

  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'testuser@example.com',
      password: 'testpass123',
    }),
  });

  assert.equal(login.status, 200);
  token = (await login.json()).token;

  const categories = server.database
    .prepare('SELECT category_id, name, type FROM categories WHERE user_id = ?')
    .all(userId);

  incomeCategoryId = categories.find((c) => c.name === 'Salary').category_id;
  expenseCategoryId = categories.find((c) => c.name === 'Food').category_id;

  const insert = server.database.prepare(`
    INSERT INTO transactions
    (user_id, category_id, type, amount, description, date, time)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (let i = 0; i < 30; i++) {
    insert.run(
      userId,
      expenseCategoryId,
      'expense',
      100 + i,
      `Test transaction ${i + 1}`,
      '2026-10-13',
      '12:00'
    );
  }
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  server.database.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('health endpoint responds with ok', async () => {
  const response = await fetch(`${base}/api/health`);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).status, 'ok');
});

test('transactions endpoint returns paginated records', async () => {
  const response = await fetch(`${base}/api/transactions?page=1&limit=10`, {
    headers: authHeaders(),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.data.length, 10);
  assert.ok(body.total >= 30);
  assert.ok(body.totalPages >= 3);
  assert.ok('category_name' in body.data[0]);
});

test('transactions endpoint rejects invalid pagination values', async () => {
  const response = await fetch(`${base}/api/transactions?page=0&limit=0`, {
    headers: authHeaders(),
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /positive integer/i);
});

test('categories endpoint filters by transaction type', async () => {
  const response = await fetch(`${base}/api/categories?type=income`, {
    headers: authHeaders(),
  });
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.ok(body.data.length >= 2);
  assert.ok(body.data.every((category) => category.type === 'income'));
});

test('list endpoint supports combined type and category filtering', async () => {
  const response = await fetch(
    `${base}/api/transactions?type=expense&category_id=${expenseCategoryId}&page=1&limit=5`,
    { headers: authHeaders() }
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.ok(body.data.length <= 5);
  assert.ok(body.data.every((transaction) => transaction.type === 'expense'));
  assert.ok(body.data.every((transaction) => transaction.category_id === expenseCategoryId));
});

test('POST validates data, creates a record, updates it, and DELETE removes it', async () => {
  const invalid = await fetch(`${base}/api/transactions`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      type: 'expense',
      amount: -5,
      description: 'Invalid amount',
      date: '2026-10-13',
      category_id: expenseCategoryId,
    }),
  });
  assert.equal(invalid.status, 400);

  const mismatchedCategory = await fetch(`${base}/api/transactions`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      type: 'expense',
      amount: 123,
      description: 'Wrong type',
      date: '2026-10-13',
      category_id: incomeCategoryId,
    }),
  });
  assert.equal(mismatchedCategory.status, 400);

  const created = await fetch(`${base}/api/transactions`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      type: 'expense',
      amount: 123,
      description: 'Automated test',
      date: '2026-10-13',
      category_id: expenseCategoryId,
    }),
  });
  assert.equal(created.status, 201);

  const body = await created.json();
  assert.equal(body.data.description, 'Automated test');

  const updated = await fetch(`${base}/api/transactions/${body.data.transaction_id}`, {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      amount: 125,
      description: 'Updated automated test',
    }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).data.amount, 125);

  const missing = await fetch(`${base}/api/transactions/999999`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  assert.equal(missing.status, 404);

  const deleted = await fetch(`${base}/api/transactions/${body.data.transaction_id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  assert.equal(deleted.status, 200);
});

test('invalid category and invalid IDs return clear errors', async () => {
  const badCategory = await fetch(`${base}/api/transactions`, {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      type: 'income',
      amount: 100,
      description: 'Bad category',
      date: '2026-10-13',
      category_id: 999999,
    }),
  });

  assert.equal(badCategory.status, 400);
  assert.match(
    (await badCategory.json()).error,
    /category does not exist|category type/i
  );

  const badId = await fetch(`${base}/api/transactions/abc`, {
    headers: authHeaders(),
  });
  assert.equal(badId.status, 404);
});
