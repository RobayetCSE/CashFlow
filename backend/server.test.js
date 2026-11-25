const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
process.env.CASHFLOW_TEST_MODE = '1';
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

  server.markEmailVerifiedForTest('testuser@example.com');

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


test('transaction comments, reactions and rating are saved and scoped', async () => {
  const id = server.database.prepare('SELECT transaction_id FROM transactions WHERE user_id=? LIMIT 1').get(userId).transaction_id;
  const path = `${base}/api/transactions/${id}`;
  const post = await fetch(`${path}/comments`, {
    method:'POST',headers:authHeaders({'Content-Type':'application/json'}),
    body: JSON.stringify({message:'Great receipt'})
  });
  assert.equal(post.status,201);
  const comments = await (await fetch(`${path}/comments`,{headers:authHeaders()})).json();
  assert.ok(comments.data.some(c=>c.message==='Great receipt'));
  const like = await fetch(`${path}/reactions`,{
    method:'PUT',headers:authHeaders({'Content-Type':'application/json'}),
    body:JSON.stringify({reaction:1})
  });
  assert.equal(like.status,200);
  assert.equal((await like.json()).data.likes,1);
  const rate = await fetch(`${path}/rating`,{
    method:'PUT',headers:authHeaders({'Content-Type':'application/json'}),
    body:JSON.stringify({stars:4})
  });
  assert.equal(rate.status,200);
  assert.equal((await rate.json()).data.averageRating,4);
  const bad = await fetch(`${path}/rating`,{
    method:'PUT',headers:authHeaders({'Content-Type':'application/json'}),
    body:JSON.stringify({stars:6})
  });
  assert.equal(bad.status,400);
  const unauthorized = await fetch(`${path}/comments`);
  assert.equal(unauthorized.status,401);
});

test('GraphQL queries and mutations require auth and only access owned transactions', async () => {
  const id = server.database.prepare('SELECT transaction_id FROM transactions WHERE user_id=? LIMIT 1').get(userId).transaction_id;
  const url = `${base}/api/graphql`;
  const query = '{ transactions(limit: 2) { transaction_id description amount } }';
  const unauth = await fetch(url, {method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({query})});
  assert.equal(unauth.status, 401);
  const ok = await fetch(url, {method: 'POST', headers: authHeaders({'Content-Type':'application/json'}), body: JSON.stringify({query})});
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).data.transactions.length, 2);
  const mutation = await fetch(url, {method:'POST',headers:authHeaders({'Content-Type':'application/json'}),
    body:JSON.stringify({query:'mutation($id:Int!){ addComment(transactionId:$id,message:"GraphQL works") { message username } }',variables:{id}})});
  assert.equal(mutation.status, 200);
  assert.equal((await mutation.json()).data.addComment.message, 'GraphQL works');
  const wrong = await fetch(url,{method:'POST',headers:authHeaders({'Content-Type':'application/json'}),
    body:JSON.stringify({query:'{ comments(transactionId:999999) { message } }'})});
  assert.equal(wrong.status, 400);
});

test('missing Cloudinary credentials return a helpful error for uploads', async () => {
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET) return;
  const id = server.database.prepare('SELECT transaction_id FROM transactions WHERE user_id=? LIMIT 1').get(userId).transaction_id;
  const response = await fetch(`${base}/api/transactions/${id}/attachments`,{
    method:'POST',headers:authHeaders({'Content-Type':'multipart/form-data; boundary=----cashflowtest'}),
    body:'------cashflowtest--\r\n'
  });
  assert.equal(response.status,503);
  assert.match((await response.json()).error,/Cloudinary not configured/);
});
