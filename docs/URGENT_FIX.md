# CashFlow urgent feature patch

## What this changes

* **Comments/reactions/rating:** persists to SQLite and emits Server-Sent Events; Flutter listens for events, refreshes counts/comments, and uses periodic fallback if offline. Transactions remain private to their owner.
* **Cloud uploads:** Cloudinary multipart JPG/PNG/WebP/PDF, 5 MB cap; now returns explicit HTTP 503 if Cloudinary credentials are missing. Uploads cannot work until you configure Cloudinary.
* **Embedded map:** OpenStreetMap map widget + one-off Nominatim location search. Requires internet and OSM tile server access. Follow OSM's usage policy for public deployments.
* **Embedded video:** native playback of direct media URLs (MP4/WebM/HLS supported by your installed platform codecs). YouTube watch links continue to open in the browser; they are not embedded.
* **GraphQL:** authenticated `/api/graphql` POST endpoint with transactions, comments, feedback, addComment, react, rate. Requires `npm install` to fetch the `graphql` dependency.
* **Rating and animations:** existing star-rating and animated counters retained.
* **Date picker:** existing Flutter picker retained.
* **Tailwind/Sass:** not available in the native Flutter widget tree; Flutter Material styling is used instead. A web dashboard implementation would be a separate task.
* **tRPC:** not implemented; GraphQL satisfies the GraphQL/tRPC choice.

## Installation

```
cd ~/Downloads
unzip CashFlow_urgent_fix.zip
cd CashFlow_urgent_fix
bash install.sh
cd ~/lab/CashFlow/backend
npm install
npm test
npm start
# In a separate terminal:
cd ~/lab/CashFlow
flutter pub get
flutter analyze
flutter run -d linux
```

If `npm test` fails because `JWT_SECRET` is missing, configure `JWT_SECRET` in `backend/.env` first (do not share the secret).

## Cloudinary

Add to `~/lab/CashFlow/backend/.env` (do not commit to GitHub):

```
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

Restart backend after saving. Never upload `.env` or API secrets.

## GraphQL example

Use an authenticated POST to `http://localhost:3000/api/graphql` with JSON body:

```
{"query":"{ transactions(limit: 5) { transaction_id description amount } }"}
```

Provide `Authorization: Bearer <your JWT>` header as with the existing REST endpoints.

## Limitations and test status

The patch was checked for JavaScript syntax with `node --check`. The package does not contain your SQLite database or `.env`. The authoring environment has no Flutter SDK, so `flutter analyze` and actual Linux playback/map integration must be run on your Linux machine. Dependency installation was incomplete in the authoring environment; backend automated tests also need to be run on your machine. Cloudinary and live external services cannot be confirmed without your own configuration.
