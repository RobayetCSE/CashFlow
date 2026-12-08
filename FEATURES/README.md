# CashFlow Feature Source Index

This directory contains feature-level explanations and review snapshots. The canonical runtime implementation remains in `lib/` and `backend/`; files copied into a feature's `source/` directory are for convenient review and must be refreshed after changes to the canonical files.

## Feature folders
01–13: see their individual README files.
14 Unique Username — implemented in Flutter and backend.
15 Email OTP — implemented; real delivery requires SMTP credentials.
16 Phone OTP — Twilio Verify adapter exists; registration/UI integration remains.
17 Expense Prediction — lightweight on-device linear regression, not a separate production ML service.
18 Monthly Reports — JSON/CSV reporting; not SAP Crystal Reports.
19 Flutter Frontend — app source snapshots.
20 Docker/GitHub Actions — backend Docker setup and CI workflow.
21 Gemini Budget Assistant — backend/UI integration; live use requires Gemini credentials.

Do not treat a README or a source snapshot as proof that an external service is configured or live.
