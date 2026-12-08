# 18. Monthly Reports

## Included implementation
- `source/feature_routes.js`: authenticated monthly report endpoint and CSV export endpoint.
- `source/advanced_features_page.dart`: month selector, totals, and CSV copy action.

## Important distinction
This implementation produces a JSON report and CSV. It is **not SAP Crystal Reports** and does not include a Crystal Reports runtime or `.rpt` template.

## Status
Monthly JSON/CSV reporting is implemented in the existing source. Crystal Reports integration is not implemented.
