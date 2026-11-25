# CashFlow — Flutter + Node.js

Current local CashFlow application source, prepared for GitHub.

## Feature index

- [01-DatePicker](FEATURES/01-DatePicker/README.md)
- [02-Tailwind-Sass](FEATURES/02-Tailwind-Sass/README.md)
- [03-Star-Rating](FEATURES/03-Star-Rating/README.md)
- [04-Embedded-Video](FEATURES/04-Embedded-Video/README.md)
- [05-Embedded-Maps](FEATURES/05-Embedded-Maps/README.md)
- [06-Animations](FEATURES/06-Animations/README.md)
- [07-GraphQL](FEATURES/07-GraphQL/README.md)
- [08-Realtime-Comments](FEATURES/08-Realtime-Comments/README.md)
- [09-Like-Dislike](FEATURES/09-Like-Dislike/README.md)
- [10-Cloudinary-Upload](FEATURES/10-Cloudinary-Upload/README.md)
- [11-REST-API](FEATURES/11-REST-API/README.md)
- [12-Authentication](FEATURES/12-Authentication/README.md)
- [13-Pagination](FEATURES/13-Pagination/README.md)
## Run locally

```bash
cd backend && npm install && npm start
# New terminal: in repository root
flutter pub get && flutter run -d linux
```

## Notes

- `.env`, SQLite databases, keys, build outputs, backups and machine-specific files are excluded.
- Set up `backend/.env` locally with your own credentials; do not commit it.
- Some feature examples are demo-only and may not be connected to the live backend.
- This repository reflects the source on the computer that ran the publisher, not old ZIP patches.

### Files held back for manual secret review

- `backend/server.js`
