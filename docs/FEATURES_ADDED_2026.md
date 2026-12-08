# CashFlow feature extension (Flutter + Node.js)

## Implemented

- **Cloudinary receipts**: original backend already supported authenticated image/PDF upload (JPEG, PNG, WEBP, PDF; 5 MB). This update adds a Flutter file picker and an attachment list on the transaction details page. Requires `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` in `backend/.env` (do not commit these values).
- **Comments**: persistent SQLite comments, GET/POST under `/api/transactions/:id/comments`.
- **Like/dislike**: PUT `{ "reaction": 1 | -1 | 0 }` and GET `/api/transactions/:id/reactions`. One vote per authenticated user; 0 clears it. UI auto-refreshes every 3 seconds.
- **Ratings**: PUT `{ "stars": 1..5 }` and GET `/api/transactions/:id/rating`; average and individual rating.
- **SSE live event feed**: GET `/api/transactions/:id/events` with `Authorization: Bearer <JWT>` gives live JSON `data:` events for comments/reactions/ratings. Flutter uses 3-second polling for Linux portability instead of consuming SSE.
- **DatePicker**: already in the original transaction form, retained.
- **Animations**: `AnimatedSwitcher` on like/dislike totals, plus Material 3 transitions already in the app.
- **OpenStreetMap access**: a location query opens an external OSM map.
- **Video link**: opens an HTTPS video URL in the system browser.

## Still incomplete / limitations

- Video is **not embedded** inside the Flutter Linux window. The video button launches a browser.
- Map is **not embedded** inside the Flutter Linux window. The map button launches a browser.
- Tailwind and Sass do not directly apply to Flutter widgets; existing Material 3 UI is styled in Dart. No Tailwind/Sass pipeline was added.
- GraphQL and tRPC are **not implemented**. Existing REST APIs remain the source of truth. tRPC usually targets TypeScript clients; choosing an actual tRPC or GraphQL integration requires API design and tooling.
- No cloud-service credentials are included. Live/cloud file upload depends on correctly configured Cloudinary credentials and connectivity.
- No Flutter/Linux runtime verification was possible in the creation environment; run `flutter pub get`, `flutter analyze`, and `flutter run -d linux` on your workstation.
- Backend dependency install/tests could not complete in the creation environment; run `npm install` and `npm test` on your workstation.

## Run

```bash
cd ~/lab/CashFlow/backend
npm install
# Place your own CLOUDINARY_* values and JWT_SECRET in backend/.env
npm test
npm start
```

In another terminal:

```bash
cd ~/lab/CashFlow
flutter pub get
flutter analyze
flutter run -d linux
```

Click the comment bubble icon in a transaction row to open the new feature screen. Comments/reactions/ratings work with the authenticated backend. To demonstrate live counts, log into two instances of the app and open the same transaction if it belongs to the same user.

## API examples

```bash
curl -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/transactions/1/comments
curl -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -X POST -d '{"message":"Looks good"}' http://localhost:3000/api/transactions/1/comments
curl -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -X PUT -d '{"reaction":1}' http://localhost:3000/api/transactions/1/reactions
curl -N -H "Authorization: Bearer $TOKEN" http://localhost:3000/api/transactions/1/events
```

For these examples, replace transaction `1` with a transaction belonging to the logged-in user.
