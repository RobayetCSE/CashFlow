'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { PhoneOtpService } = require('./phone_otp');

test('phone OTP refuses to send when Twilio is not configured', async () => {
  const service = new PhoneOtpService({});
  await assert.rejects(() => service.requestCode('+8801712345678'), /not configured/i);
});

test('phone OTP validates E.164 phone numbers', async () => {
  const service = new PhoneOtpService({
    TWILIO_ACCOUNT_SID: 'AC123',
    TWILIO_AUTH_TOKEN: 'secret',
    TWILIO_VERIFY_SERVICE_SID: 'VA123',
  }, async () => { throw new Error('fetch should not be called for invalid phone'); });
  await assert.rejects(() => service.requestCode('01712345678'), /E.164/i);
});

test('phone OTP verifies approved Twilio responses', async () => {
  const service = new PhoneOtpService({
    TWILIO_ACCOUNT_SID: 'AC123',
    TWILIO_AUTH_TOKEN: 'secret',
    TWILIO_VERIFY_SERVICE_SID: 'VA123',
  }, async (_url, options) => {
    assert.equal(options.method, 'POST');
    return { ok: true, json: async () => ({ status: 'approved' }) };
  });
  assert.deepEqual(await service.verifyCode('+8801712345678', '123456'), {
    verified: true, status: 'approved',
  });
});
