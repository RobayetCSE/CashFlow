# Phone OTP adapter

This is a real Twilio Verify adapter for sending and checking SMS verification codes.
It is not yet wired into the Flutter registration screen or CashFlow HTTP routes.
Configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_VERIFY_SERVICE_SID`
in the backend environment before use. Never commit these secrets.
Phone numbers must use E.164 format (for Bangladesh, `+880...`).
