# 15. Email OTP Verification

## Included implementation
- `source/server.js`: SMTP-backed OTP send/verify endpoints, 10-minute expiry, 60-second resend cooldown, five-attempt limit, hashed OTP storage, and verified-email requirement at registration.
- `source/auth_page.dart`: send, resend, and verify OTP UI.
- `source/auth_service.dart`: Flutter client calls for `/api/auth/send-otp` and `/api/auth/verify-otp`.
- `source/.env.example`: SMTP configuration template.

## Configuration
Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`, `JWT_SECRET`, and `OTP_SECRET` in `backend/.env`. Never commit `backend/.env`.

## Status
Backend and Flutter flow are implemented. Real email delivery requires valid SMTP credentials; without them the API intentionally returns HTTP 503.
