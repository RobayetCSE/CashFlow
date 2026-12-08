# CashFlow — Flutter + Node.js

Flutter personal income/expense tracker with a Node.js + SQLite API.

## Feature documentation

| # | Feature | Documentation |
|---:|---|---|
| 01 | Date Picker | [README](FEATURES/01-DatePicker/README.md) |
| 02 | Tailwind / Sass | [README](FEATURES/02-Tailwind-Sass/README.md) |
| 03 | Star Rating | [README](FEATURES/03-Star-Rating/README.md) |
| 04 | Embedded Video | [README](FEATURES/04-Embedded-Video/README.md) |
| 05 | Embedded Maps | [README](FEATURES/05-Embedded-Maps/README.md) |
| 06 | Animations | [README](FEATURES/06-Animations/README.md) |
| 07 | GraphQL | [README](FEATURES/07-GraphQL/README.md) |
| 08 | Realtime Comments | [README](FEATURES/08-Realtime-Comments/README.md) |
| 09 | Like / Dislike | [README](FEATURES/09-Like-Dislike/README.md) |
| 10 | Cloudinary Upload | [README](FEATURES/10-Cloudinary-Upload/README.md) |
| 11 | REST API | [README](FEATURES/11-REST-API/README.md) |
| 12 | Authentication | [README](FEATURES/12-Authentication/README.md) |
| 13 | Pagination | [README](FEATURES/13-Pagination/README.md) |
| 14 | Unique Username | [README + source snapshot](FEATURES/14-Unique-Username/README.md) |
| 15 | Email OTP | [README + source snapshot](FEATURES/15-Email-OTP/README.md) |
| 16 | Phone OTP | [README + source snapshot](FEATURES/16-Phone-OTP/README.md) |
| 17 | Expense Prediction | [README + source snapshot](FEATURES/17-ML-Expense-Prediction/README.md) |
| 18 | Monthly Reports | [README + source snapshot](FEATURES/18-Monthly-Reports/README.md) |
| 19 | Flutter Frontend | [README + source snapshot](FEATURES/19-Flutter-Frontend/README.md) |
| 20 | Docker / GitHub Actions | [README + source snapshot](FEATURES/20-Docker-GitHub-Actions/README.md) |
| 21 | Gemini Budget Assistant | [README + source snapshot](FEATURES/21-Gemini-Budget-Assistant/README.md) |

The feature folders contain review copies of related source files. The canonical runtime source remains in `lib/` and `backend/`; update those files first and refresh the snapshots when code changes.

## Run locally

Backend:

```bash
cd backend
cp .env.example .env
npm install
npm start
```

Flutter app (in another terminal, from the repository root):

```bash
flutter pub get
flutter run -d linux
```

## Run backend with Docker

```bash
cp backend/.env.example backend/.env
docker compose up --build
```

The backend listens on port `3000` and stores SQLite data in a persistent Docker volume.

## External configuration

- Email OTP requires SMTP values and `OTP_SECRET` in `backend/.env`.
- Phone OTP requires Twilio Verify credentials. Its API adapter is not yet connected to the Flutter registration screen/account record.
- Gemini assistant requires `GEMINI_API_KEY` and `CASHFLOW_AI_PROVIDER=gemini`.
- Keep all credentials in local environment files. Never commit `.env` or API keys.

## Implementation notes

- Monthly report currently exports JSON/CSV; it is not SAP Crystal Reports.
- Expense prediction is a lightweight on-device linear-regression trend estimate, not a separate production ML service.
- Docker/CI configuration is included; GitHub Actions must run on the remote repository to provide hosted CI results.
- `FEATURES/README.md` summarizes the implementation status and important limitations.
