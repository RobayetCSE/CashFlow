# 21. Gemini Budget Assistant

## Included implementation
- `source/feature_routes.js`: authenticated `/api/feature/ai` route with Gemini `generateContent` integration and safe account-total context.
- `source/advanced_features_page.dart`: Flutter question/answer UI.
- Provider selection uses `CASHFLOW_AI_PROVIDER=gemini`.

## Configuration
Set `GEMINI_API_KEY` and optionally `GEMINI_MODEL` in `backend/.env`. Keep the API key on the backend; never embed it in Flutter or commit it.

## Status
Gemini backend integration and Flutter UI are present. A valid Google AI Studio API key, available model, network access, and quota are required for live responses. It is not possible to verify live Gemini calls without credentials.
