/// Fits ordinary least-squares regression on completed months on the device.
class ExpensePredictor {
  static final _monthPattern = RegExp(r'^([0-9]{4})-(0[1-9]|1[0-2])$');

  static double? predict(List<dynamic> history, {required DateTime now}) {
    final currentMonth = now.year * 12 + now.month;
    final values = <int, double>{};
    for (final row in history) {
      if (row is! Map || row['month'] is! String) continue;
      final match = _monthPattern.firstMatch(row['month'] as String);
      final expense = row['expense'];
      if (match == null ||
          expense is! num ||
          !expense.isFinite ||
          expense < 0) {
        continue;
      }
      final month = int.parse(match[1]!) * 12 + int.parse(match[2]!);
      if (month < currentMonth) values[month] = expense.toDouble();
    }
    if (values.length < 3) return null;

    final meanMonth = values.keys.reduce((a, b) => a + b) / values.length;
    final meanExpense = values.values.reduce((a, b) => a + b) / values.length;
    var covariance = 0.0;
    var variance = 0.0;
    for (final entry in values.entries) {
      final offset = entry.key - meanMonth;
      covariance += offset * (entry.value - meanExpense);
      variance += offset * offset;
    }
    final estimate =
        meanExpense + covariance / variance * (currentMonth + 1 - meanMonth);
    return estimate.isFinite
        ? estimate.clamp(0.0, double.infinity).toDouble()
        : null;
  }
}
