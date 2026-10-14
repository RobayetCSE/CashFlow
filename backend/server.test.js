const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApiServer } = require('./server');

let server;
let base;
let tempDir;

test.before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cashflow-api-test-'));
  server = createApiServer(path.join(tempDir, 'test.sqlite'));
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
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
  const response = await fetch(`${base}/api/transactions?page=1&limit=10`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.data.length, 10);
  assert.ok(body.total >= 25);
  assert.ok(body.totalPages >= 3);
  assert.ok('category_name' in body.data[0]);
});

test('transactions endpoint rejects invalid pagination values', async () => {
  const response = await fetch(`${base}/api/transactions?page=0&limit=0`);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /positive integer/i);
});

test('categories endpoint filters by transaction type', async () => {
  const response = await fetch(`${base}/api/categories?type=income`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.ok(body.data.length >= 2);
  assert.ok(body.data.every((category) => category.type === 'income'));
});

test('list endpoint supports combined type and category filtering', async () => {
  const response = await fetch(`${base}/api/transactions?type=expense&category_id=3&page=1&limit=5`);
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.ok(body.data.length <= 5);
  assert.ok(body.data.every((transaction) => transaction.type === 'expense'));
  assert.ok(body.data.every((transaction) => transaction.category_id === 3));
});

test('POST validates data, creates a record, updates it, and DELETE removes it', async () => {
  const invalid = await fetch(`${base}/api/transactions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'expense', amount: -5, description: 'Invalid amount', date: '2026-10-13', category_id: 3 }),
  });
  assert.equal(invalid.status, 400);

  const mismatchedCategory = await fetch(`${base}/api/transactions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'expense', amount: 123, description: 'Wrong type', date: '2026-10-13', category_id: 1 }),
  });
  assert.equal(mismatchedCategory.status, 400);

  const created = await fetch(`${base}/api/transactions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'expense', amount: 123, description: 'Automated test', date: '2026-10-13', category_id: 3 }),
  });
  assert.equal(created.status, 201);
  const body = await created.json();
  assert.equal(body.data.description, 'Automated test');

  const updated = await fetch(`${base}/api/transactions/${body.data.transaction_id}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 125, description: 'Updated automated test' }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).data.amount, 125);

  const missing = await fetch(`${base}/api/transactions/999999`, { method: 'DELETE' });
  assert.equal(missing.status, 404);

  const deleted = await fetch(`${base}/api/transactions/${body.data.transaction_id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);
});

test('invalid category and invalid IDs return clear errors', async () => {
  const badCategory = await fetch(`${base}/api/transactions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'income', amount: 100, description: 'Bad category', date: '2026-10-13', category_id: 999 }),
  });
  assert.equal(badCategory.status, 400);
  assert.match((await badCategory.json()).error, /category does not exist|category type/i);

  const badId = await fetch(`${base}/api/transactions/abc`);
  assert.equal(badId.status, 404);
});
