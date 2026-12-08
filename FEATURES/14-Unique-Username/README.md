# 14. Unique Username

## Included implementation
- `source/server.js`: `GET /api/auth/check-username`, registration validation, and SQLite `UNIQUE` constraint on usernames.
- `source/auth_page.dart`: debounced availability check and registration UI.
- `source/auth_service.dart`: Flutter HTTP client methods.

## Runtime source of truth
The maintained implementation is in `backend/server.js`, `lib/project/app_pages/auth_page.dart`, and `lib/project/app_services/auth_service.dart`. The files under `source/` are a review snapshot; edit the runtime source of truth, then refresh this snapshot.

## Status
Implemented in the current app/backend source. Username uniqueness is enforced both by a pre-check and the database unique constraint.
