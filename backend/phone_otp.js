'use strict';

const crypto = require('node:crypto');

/**
 * Minimal Twilio Verify REST adapter.
 * Configure TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID.
 * This module is intentionally provider-specific and does not log OTP codes.
 */
class PhoneOtpService {
  constructor(env = process.env, fetchImpl = fetch) {
    this.accountSid = env.TWILIO_ACCOUNT_SID;
    this.authToken = env.TWILIO_AUTH_TOKEN;
    this.serviceSid = env.TWILIO_VERIFY_SERVICE_SID;
    this.fetch = fetchImpl;
  }

  isConfigured() {
    return Boolean(this.accountSid && this.authToken && this.serviceSid);
  }

  async requestCode(phoneNumber) {
    if (!this.isConfigured()) throw new Error('Phone OTP is not configured. Set Twilio Verify credentials.');
    if (typeof phoneNumber !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
      throw new Error('Phone number must be in E.164 format, for example +8801XXXXXXXXX.');
    }
    return this.#post('Verifications', { To: phoneNumber, Channel: 'sms' });
  }

  async verifyCode(phoneNumber, code) {
    if (!this.isConfigured()) throw new Error('Phone OTP is not configured. Set Twilio Verify credentials.');
    if (typeof phoneNumber !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
      throw new Error('Phone number must be in E.164 format.');
    }
    if (typeof code !== 'string' || !/^\d{4,10}$/.test(code)) {
      throw new Error('Verification code must contain 4 to 10 digits.');
    }
    const result = await this.#post('VerificationCheck', { To: phoneNumber, Code: code });
    return { verified: result.status === 'approved', status: result.status };
  }

  async #post(resource, values) {
    const url = `https://verify.twilio.com/v2/Services/${this.serviceSid}/${resource}`;
    const body = new URLSearchParams(values);
    const auth = Buffer.from(`${this.accountSid}:${this.authToken}`).toString('base64');
    const response = await this.fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      signal: AbortSignal.timeout(12000),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(payload.message || `Twilio Verify request failed (${response.status}).`);
    }
    return payload;
  }
}

module.exports = { PhoneOtpService };
