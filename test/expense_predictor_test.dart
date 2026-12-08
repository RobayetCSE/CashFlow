import 'package:cashflow/project/app_services/expense_predictor.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final now = DateTime(2026, 11);
  const history = [
    {'month': '2026-07', 'expense': 10},
    {'month': '2026-10', 'expense': 40},
    {'month': '2026-08', 'expense': 20},
    {'month': '2026-11', 'expense': 10000},
    {'month': '2026-12', 'expense': 10000},
  ];

  test('forecasts next month using actual month gaps and completed months', () {
    expect(ExpensePredictor.predict(history, now: now), closeTo(60, 1e-8));
  });

  test('requires three distinct completed months', () {
    expect(
      ExpensePredictor.predict(history.skip(1).toList(), now: now),
      isNull,
    );
  });

  test('clamps negative forecasts to zero', () {
    expect(
      ExpensePredictor.predict(const [
        {'month': '2026-07', 'expense': 30},
        {'month': '2026-08', 'expense': 20},
        {'month': '2026-09', 'expense': 10},
      ], now: now),
      0,
    );
  });
}
