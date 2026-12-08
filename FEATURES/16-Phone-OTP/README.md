# 16. Phone OTP

## Included implementation
- `source/phone_otp.js`: Twilio Verify adapter for SMS OTP requests and verification.
- `source/server.js`: `POST /api/auth/send-phone-otp` and `POST /api/auth/verify-phone-otp` API routes.
- `source/phone_otp.test.js`: tests for missing credentials, E.164 validation, and approved verification responses.

## Configuration
Set `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID` in `backend/.env`. Phone numbers must be E.164 formatted, such as `+8801XXXXXXXXX`.

## Status
Backend API and provider adapter are implemented. The endpoints are not yet connected to the Flutter registration screen or tied to the new account record. Real SMS requires Twilio Verify credentials and service configuration.
