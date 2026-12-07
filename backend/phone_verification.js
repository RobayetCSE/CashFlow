'use strict';

const { randomUUID } = require('node:crypto');
const windowMs = 10 * 60_000;

function createPhoneVerification(verifiedEmails) {
  const challenges = new Map();
  const emailProofs = new Map();

  function issueEmailProof(email) {
    for (const key of emailProofs.keys()) {
      if (!(verifiedEmails.get(key) > Date.now())) emailProofs.delete(key);
    }
    const proof = randomUUID();
    emailProofs.set(email, proof);
    return proof;
  }

  function settings() {
    const { TWILIO_ACCOUNT_SID: account, TWILIO_AUTH_TOKEN: token,
      TWILIO_VERIFY_SERVICE_SID: service } = process.env;
    return /^AC[0-9a-f]{32}$/i.test(account || '') &&
      /^VA[0-9a-f]{32}$/i.test(service || '') && token
      ? { account, token, service } : null;
  }

  function required() {
    return process.env.CASHFLOW_REQUIRE_PHONE_VERIFICATION === '1' || Boolean(settings());
  }

  async function twilio(config, path, fields) {
    const response = await fetch(
      `https://verify.twilio.com/v2/Services/${config.service}/${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(config.account + ':' + config.token).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams(fields),
        signal: AbortSignal.timeout(8000),
      }
    );
    if (response.status === 404 && path === 'VerificationCheck') return 'expired';
    if (!response.ok) throw new Error('SMS verification provider unavailable');
    return (await response.json()).status;
  }

  async function handle(req, res, pathname, readBody, json) {
    if (req.method === 'GET' && pathname === '/api/auth/phone-verification') {
      json(res, 200, { required: required() });
      return true;
    }
    const send = pathname === '/api/auth/send-phone-otp';
    if (req.method !== 'POST' || (!send && pathname !== '/api/auth/verify-phone-otp')) return false;

    const config = settings();
    if (!config) {
      json(res, 503, { error: 'SMS verification is unavailable' });
      return true;
    }
    const body = await readBody(req);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';
    const emailExpiry = verifiedEmails.get(email);
    if (!(emailExpiry > Date.now()) || !body.emailProof ||
        body.emailProof !== emailProofs.get(email)) {
      json(res, 403, { error: 'Verify your email first' });
      return true;
    }
    if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
      json(res, 400, { error: 'Enter a phone number in international +countrycode format' });
      return true;
    }
    const now = Date.now();
    for (const [key, challenge] of challenges) {
      if (challenge.expiresAt <= now && !challenge.busy) challenges.delete(key);
    }
    let challenge = challenges.get(email);
    if (challenge?.busy || (send && challenge && now - challenge.sentAt < 60_000)) {
      json(res, 429, { error: 'Wait before trying SMS verification again' });
      return true;
    }
    if (send) {
      challenge = { id: randomUUID(), phone, emailExpiry, sentAt: now,
        expiresAt: Math.min(now + windowMs, emailExpiry), attempts: 0, sent: false };
      challenges.set(email, challenge);
    } else if (!challenge?.sent || challenge.emailExpiry !== emailExpiry ||
        challenge.phone !== phone || challenge.id !== body.challenge ||
        challenge.proof || challenge.attempts >= 5 ||
        typeof body.code !== 'string' || !/^\d{4,10}$/.test(body.code)) {
      json(res, 400, { error: 'Request a new SMS or check the phone number and code' });
      return true;
    }
    challenge.busy = true;
    try {
      if (send) {
        if (await twilio(config, 'Verifications', { To: phone, Channel: 'sms' }) !== 'pending') {
          throw new Error('Unable to start SMS verification');
        }
        challenge.sent = true;
        json(res, 200, { challenge: challenge.id });
      } else {
        challenge.attempts++;
        const status = await twilio(config, 'VerificationCheck', { To: phone, Code: body.code });
        if (status !== 'approved' || challenge.expiresAt <= Date.now() ||
            verifiedEmails.get(email) !== emailExpiry) {
          json(res, 400, { error: 'The SMS code is invalid or expired' });
          return true;
        }
        challenge.proof = randomUUID();
        json(res, 200, { proof: challenge.proof });
      }
    } catch {
      json(res, 502, { error: 'SMS verification provider unavailable. Please try again.' });
    } finally {
      challenge.busy = false;
    }
    return true;
  }

  function verifiedPhone(email, proof) {
    const record = challenges.get(email);
    if (record?.proof && proof === record.proof && record.expiresAt > Date.now() &&
        verifiedEmails.get(email) === record.emailExpiry) return record.phone;
    return null;
  }

  return { required, handle, verifiedPhone, issueEmailProof, consume(email) {
    challenges.delete(email);
    emailProofs.delete(email);
  } };
}

module.exports = { createPhoneVerification };
