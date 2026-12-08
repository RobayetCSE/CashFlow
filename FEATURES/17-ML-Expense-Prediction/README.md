# 17. Expense Prediction

## Included implementation
- `source/advanced_features_page.dart`: on-device linear regression prediction using monthly expense history.
- `source/feature_routes.js`: authenticated insights endpoint that supplies monthly aggregates.

## Algorithm and limits
The app uses simple least-squares linear regression over monthly expense totals. It requires at least three months of history and clamps negative forecasts to zero. This is a lightweight trend estimate, not a trained production ML model.

## Status
Prediction code and the data endpoint are present. Prediction quality depends on transaction history; no separate Python/ML service or model artifact is included.
