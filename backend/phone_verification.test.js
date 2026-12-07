'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createApiServer } = require('./server');

test('registers only after email OTP and email-bound SMS approval, and enforces uniqueness', async (t) => {
  const sampleEnv = {
    JWT_SECRET: require('node:crypto').randomBytes(32).toString('hex'),
    TWILIO_ACCOUNT_SID: 'AC' + 'a'.repeat(32),
    TWILIO_VERIFY_SERVICE_SID: 'VA' + 'b'.repeat(32),
    TWILIO_AUTH_TOKEN: 'mock-test-only',
    EMAIL_USER: 'cashflow@example.test',
    EMAIL_APP_PASSWORD: 'mock-test-only',
  };
  const previous = Object.fromEntries(Object.keys(sampleEnv).map((k) => [k, process.env[k]]));
  Object.assign(process.env, sampleEnv);
  const server = createApiServer(':memory:');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    server.database.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const originalFetch = globalThis.fetch;
  const deliveredOtps = new Map();
  t.mock.method(require('nodemailer'), 'createTransport', () => ({
    async sendMail(message) {
      const [, otp] = message.text.match(/verification code is (\d{6})/);
      deliveredOtps.set(message.to, otp);
    },
  }));
  let sends = 0;
  t.mock.method(globalThis, 'fetch', (url, options) => {
    if (!url.startsWith('https://verify.twilio.com/')) return originalFetch(url, options);
    assert.equal(options.body.get('To'), '+12025550123');
    if (url.endsWith('/Verifications')) {
      sends++;
      assert.equal(options.body.get('Channel'), 'sms');
      return Promise.resolve(Response.json({ status: 'pending' }));
    }
    assert.ok(url.endsWith('/VerificationCheck'));
    return Promise.resolve(Response.json({
      status: options.body.get('Code') === '123456' ? 'approved' : 'pending',
    }));
  });
  const post = (route, body) => fetch(`http://127.0.0.1:${server.address().port}/api/auth/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const first = { email: 'first@example.com', username: 'first', password: 'fixture-pass-123' };
  const second = { email: 'second@example.com', username: 'second', password: 'fixture-pass-123' };
  const phone = '+12025550123';
  assert.equal((await post('send-phone-otp', { email: first.email, phone })).status, 403);
  async function verifyEmail(email) {
    assert.equal((await post('send-otp', { email })).status, 200);
    const otp = deliveredOtps.get(email);
    assert.match(otp, /^\d{6}$/);
    const incorrect = (otp[0] === '9' ? '0' : '9') + otp.slice(1);
    assert.equal((await post('verify-otp', { email, otp: incorrect })).status, 400);
    const verified = await post('verify-otp', { email, otp });
    assert.equal(verified.status, 200);
    return (await verified.json()).emailProof;
  }

  const emailProof = await verifyEmail(first.email);
  assert.equal((await post('send-phone-otp', { email: first.email, phone })).status, 403);
  assert.equal((await post('register', first)).status, 403);

  async function approve(email, emailProof) {
    const input = { email, emailProof, phone };
    const sent = await post('send-phone-otp', input);
    assert.equal(sent.status, 200);
    const { challenge } = await sent.json();
    assert.equal((await post('send-phone-otp', input)).status, 429);
    assert.equal((await post('verify-phone-otp', { ...input, challenge, code: '222222' })).status, 400);
    const approved = await post('verify-phone-otp', { ...input, challenge, code: '123456' });
    assert.equal(approved.status, 200);
    return (await approved.json()).proof;
  }

  const phoneProof = await approve(first.email, emailProof);
  const secondEmailProof = await verifyEmail(second.email);
  assert.equal((await post('register', { ...second, phoneProof })).status, 403);
  const registered = await post('register', { ...first, phoneProof });
  assert.equal(registered.status, 201);
  const { user } = await registered.json();
  assert.equal(server.database.prepare('SELECT phone FROM verified_phones WHERE user_id=?').get(user.user_id).phone, phone);
  assert.equal((await post('register', { ...first, phoneProof })).status, 409);

  const secondProof = await approve(second.email, secondEmailProof);
  assert.equal((await post('register', { ...second, phoneProof: secondProof })).status, 409);
  assert.equal(sends, 2);
});
