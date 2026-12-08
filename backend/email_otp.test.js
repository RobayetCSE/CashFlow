'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

process.env.CASHFLOW_TEST_MODE = '1';
process.env.JWT_SECRET = 'cashflow-test-jwt-secret';
delete process.env.SMTP_HOST;
delete process.env.SMTP_USER;
delete process.env.SMTP_PASS;
delete process.env.MAIL_FROM;
const { createApiServer } = require('./server');

let server;
let base;
let tempDir;

test.before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cashflow-email-otp-'));
  server = createApiServer(path.join(tempDir, 'email-otp.sqlite'));
  server.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
  server.database.close();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('email OTP send route validates email and requires SMTP configuration', async () => {
  const invalid = await fetch(`${base}/api/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'not-an-email' }),
  });
  assert.equal(invalid.status, 400);

  const unconfigured = await fetch(`${base}/api/auth/send-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.com' }),
  });
  assert.equal(unconfigured.status, 503);
});

test('registration is rejected until email has been verified', async () => {
  const response = await fetch(`${base}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username: 'notverified',
      email: 'notverified@example.com',
      password: 'password123',
    }),
  });
  assert.equal(response.status, 403);
  assert.match((await response.json()).error, /verify your email/i);
});

test('OTP verification rejects malformed and unknown codes', async () => {
  const response = await fetch(`${base}/api/auth/verify-otp`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'person@example.com', otp: '123' }),
  });
  assert.equal(response.status, 400);
});
