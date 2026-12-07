const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Writable } = require('node:stream');
process.env.CASHFLOW_TEST_MODE = '1';
process.env.CASHFLOW_REQUIRE_PHONE_VERIFICATION = '0';
process.env.TWILIO_VERIFY_SERVICE_SID = '';
process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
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

test('username availability reflects registered accounts without modifying them', async () => {
  const check = (username) => fetch(`${base}/api/auth/check-username?${new URLSearchParams({ username })}`);
  assert.equal((await check('ab')).status, 400);
  assert.equal((await (await check('testuser')).json()).available, false);
  assert.equal((await (await check('new-test-username')).json()).available, true);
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

test('uploaded images go through Cloudinary and can be listed and deleted', async (t) => {
  const cloudinary = require('cloudinary').v2;
  const config = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];
  for (const key of config) {
    const previous = process.env[key];
    process.env[key] = 'test-fixture';
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }

  const upload = new URL('https://res.cloudinary.com/test/image/upload/receipt.jpg').href;
  const bytes = fs.readFileSync(path.join(__dirname, 'test-upload.jpg'));
  t.mock.method(cloudinary.uploader, 'upload_stream', (options, callback) => {
    assert.equal(options.resource_type, 'image');
    const chunks = [];
    return new Writable({
      write(chunk, _, done) {
        chunks.push(chunk);
        done();
      },
      final(done) {
        assert.deepEqual(Buffer.concat(chunks), bytes);
        callback(null, { public_id: 'fixture-receipt', secure_url: upload, resource_type: 'image', bytes: bytes.length });
        done();
      },
    });
  });
  const remove = t.mock.method(cloudinary.uploader, 'destroy', async (publicId) => {
    assert.equal(publicId, 'fixture-receipt');
    return { result: 'ok' };
  });
  const { transaction_id: id } = server.database.prepare('SELECT transaction_id FROM transactions WHERE user_id=? LIMIT 1').get(userId);
  const endpoint = `${base}/api/transactions/${id}/attachments`;
  const form = new FormData();
  form.set('file', new Blob([bytes], { type: 'image/jpeg' }), 'receipt.jpg');
  const created = await fetch(endpoint, { method: 'POST', headers: authHeaders(), body: form });
  assert.equal(created.status, 201);
  const { data: attachment } = await created.json();
  assert.equal(attachment.secure_url, upload);
  assert.equal(attachment.mime_type, 'image/jpeg');
  assert.equal((await fetch(endpoint)).status, 401);
  const list = () => fetch(endpoint, { headers: authHeaders() }).then((response) => response.json());
  assert.deepEqual((await list()).data, [attachment]);
  assert.equal((await fetch(`${endpoint}/${attachment.attachment_id}`, { method: 'DELETE', headers: authHeaders() })).status, 200);
  assert.equal(remove.mock.callCount(), 1);
  assert.deepEqual((await list()).data, []);
});

test('advanced reports require login and scope JSON, CSV and insights to the account', async () => {
  const endpoint = `${base}/api/feature`;
  const add = server.database.prepare(`
    INSERT INTO transactions (user_id, category_id, type, amount, description, date, time)
    VALUES (?, ?, 'expense', ?, ?, '2025-02-05', '12:00')
  `);
  add.run(userId, expenseCategoryId, 75, 'Private fixture');
  assert.equal((await fetch(`${endpoint}/report`)).status, 401);

  const report = await fetch(`${endpoint}/report?month=2025-02`, { headers: authHeaders() });
  assert.equal(report.status, 200);
  assert.deepEqual((await report.json()).totals, { income: 0, expense: 75, balance: -75, count: 1 });
  const invalid = await fetch(`${endpoint}/report?month=2025-13`, { headers: authHeaders() });
  assert.equal(invalid.status, 400);

  const csv = await fetch(`${endpoint}/report.csv?month=2025-02`, { headers: authHeaders() });
  assert.match(csv.headers.get('content-type'), /^text\/csv/);
  assert.match(await csv.text(), /"75","Private fixture"/);
  const insights = await fetch(`${endpoint}/insights`, { headers: authHeaders() });
  assert.equal(insights.status, 200);
  assert.deepEqual((await insights.json()).monthly[0], { month: '2025-02', income: 0, expense: 75 });

  server.markEmailVerifiedForTest('advanced-other@example.com');
  const credentials = { username: 'advancedother', email: 'advanced-other@example.com', password: 'testpass123' };
  const registration = await fetch(`${base}/api/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
  });
  assert.equal(registration.status, 201);
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(credentials),
  });
  const other = { Authorization: `Bearer ${(await login.json()).token}` };
  const otherReport = await fetch(`${endpoint}/report?month=2025-02`, { headers: other });
  assert.equal(otherReport.status, 200);
  assert.deepEqual((await otherReport.json()).transactions, []);
  const otherCsv = await fetch(`${endpoint}/report.csv?month=2025-02`, { headers: other });
  assert.equal(await otherCsv.text(), 'date,type,category_name,amount,description');
  const otherInsights = await fetch(`${endpoint}/insights`, { headers: other });
  assert.deepEqual((await otherInsights.json()).monthly, []);

  const crystalUrl = `${endpoint}/report.xml?month=2025-02`;
  assert.equal((await fetch(crystalUrl)).status, 401);
  assert.equal((await fetch(`${endpoint}/report.xml?month=2025-00`, { headers: authHeaders() })).status, 400);
  const otherCrystal = await fetch(crystalUrl, { headers: other });
  assert.equal(otherCrystal.status, 200);
  assert.doesNotMatch(await otherCrystal.text(), /<Transactions>/);

  add.run(userId, expenseCategoryId, 0.0000001, 'খাবার & <snacks>');
  const crystal = await fetch(crystalUrl, { headers: authHeaders() });
  assert.equal(crystal.status, 200);
  assert.match(crystal.headers.get('content-type'), /^application\/xml/);
  assert.equal(crystal.headers.get('cache-control'), 'no-store');
  assert.equal(crystal.headers.get('content-disposition'), 'attachment; filename="cashflow-2025-02.xml"');
  const xml = await crystal.text();
  assert.equal((xml.match(/<Transactions>/g) ?? []).length, 2);
  assert.match(xml, /<date>2025-02-05T00:00:00<\/date>/);
  assert.match(xml, /<amount>0\.0000001<\/amount>/);
  assert.match(xml, /<description>খাবার &amp; &lt;snacks&gt;<\/description>/);
});

test('AI route handles missing config and uses only aggregates and the question', async (t) => {
  const originalKey = process.env.OPENAI_API_KEY;
  t.after(() => {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  });
  delete process.env.OPENAI_API_KEY;
  const request = (question) => fetch(`${base}/api/feature/ai`, {
    method: 'POST', headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ question }),
  });
  assert.equal((await request('How can I budget?')).status, 503);
  process.env.OPENAI_API_KEY = 'mock-provider-test-only';
  assert.equal((await request('?')).status, 400);

  const realFetch = globalThis.fetch;
  let sent;
  let providerResponse = { choices: [{ message: { content: 'সাপ্তাহিক বাজেট ঠিক করুন।' } }] };
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url !== 'https://api.openai.com/v1/chat/completions') {
      return realFetch(url, options);
    }
    sent = JSON.parse(options.body);
    return Promise.resolve(Response.json(providerResponse));
  });

  const answer = await request('কীভাবে বাজেট করব?');
  assert.equal(answer.status, 200);
  assert.deepEqual(await answer.json(), { answer: 'সাপ্তাহিক বাজেট ঠিক করুন।' });
  assert.equal(sent.max_completion_tokens, 480);
  assert.match(sent.messages[1].content, /"income".*"expense".*"balance".*"count"/);
  assert.match(sent.messages[1].content, /কীভাবে বাজেট করব\?/);
  assert.doesNotMatch(sent.messages[1].content, /testuser|Private fixture|Test transaction/);
  providerResponse = { choices: [] };
  assert.equal((await request('How can I budget?')).status, 502);
});

test('Gemini answers with account aggregates and keeps API errors safe', async (t) => {
  const vars = ['CASHFLOW_AI_PROVIDER', 'GEMINI_API_KEY', 'GEMINI_MODEL', 'OPENAI_API_KEY'];
  const previous = Object.fromEntries(vars.map((name) => [name, process.env[name]]));
  t.after(() => {
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  process.env.CASHFLOW_AI_PROVIDER = 'gemini';
  delete process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_MODEL;
  delete process.env.OPENAI_API_KEY;
  const request = (headers = authHeaders({ 'Content-Type': 'application/json' })) => fetch(`${base}/api/feature/ai`, {
    method: 'POST', headers, body: JSON.stringify({ question: 'কীভাবে খরচ কমাব?' }),
  });
  assert.equal((await request({ 'Content-Type': 'application/json' })).status, 401);
  assert.equal((await request()).status, 503);
  process.env.GEMINI_API_KEY = 'cashflow-gemini-test-key';
  const realFetch = globalThis.fetch;
  let status = 200;
  let payload = { candidates: [{ content: { parts: [
    { thought: true, text: 'Internal model reasoning.' },
    { text: 'সাপ্তাহিক খরচের সীমা ঠিক করুন।' },
  ] } }] };
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (url.startsWith(base)) return realFetch(url, options);
    assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent');
    assert.equal(options.headers['x-goog-api-key'], 'cashflow-gemini-test-key');
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.match(body.contents[0].parts[0].text, /"income".*"expense".*"balance".*"count"/);
    assert.match(body.contents[0].parts[0].text, /কীভাবে খরচ কমাব\?/);
    assert.doesNotMatch(body.contents[0].parts[0].text, /testuser|Private fixture|Test transaction/);
    return Promise.resolve(Response.json(payload, { status }));
  });
  const reply = await request();
  assert.equal(reply.status, 200);
  assert.deepEqual(await reply.json(), { answer: 'সাপ্তাহিক খরচের সীমা ঠিক করুন।' });
  payload = { candidates: [] };
  assert.match((await (await request()).json()).error, /returned no text/);
  status = 429;
  payload = { error: { message: 'Private provider response' } };
  const limited = await request();
  assert.equal(limited.status, 502);
  const error = (await limited.json()).error;
  assert.match(error, /Gemini quota reached.*HTTP 429/);
  assert.doesNotMatch(error, /Private provider response/);
});

test('live SSE publishes comment, reaction and rating updates to an open connection', async () => {
  const { transaction_id: id } = server.database.prepare(
    'SELECT transaction_id FROM transactions WHERE user_id=? LIMIT 1'
  ).get(userId);
  const endpoint = `${base}/api/transactions/${id}`;
  const response = await fetch(`${endpoint}/events`, {
    headers: authHeaders(),
    signal: AbortSignal.timeout(4000),
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const updates = [
    ['comments', 'POST', { message: 'SSE fixture' }, 'comment'],
    ['reactions', 'PUT', { reaction: -1 }, 'reaction'],
    ['rating', 'PUT', { stars: 5 }, 'rating'],
  ];
  try {
    let pending = '';
    for (const [suffix, method, payload, type] of updates) {
      const mutation = await fetch(`${endpoint}/${suffix}`, {
        method, headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });
      assert.ok(mutation.ok);
      await mutation.json();
      while (!pending.includes('data: ') || !pending.endsWith('\n\n')) {
        const { done, value } = await reader.read();
        assert.equal(done, false);
        pending += decoder.decode(value, { stream: true });
      }
      const line = pending.split('\n').find((item) => item.startsWith('data: '));
      assert.equal(JSON.parse(line.slice(6)).type, type);
      pending = '';
    }
  } finally {
    await reader.cancel();
  }
});
