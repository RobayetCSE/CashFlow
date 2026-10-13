import 'package:cashflow/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('CashFlow dashboard displays transaction form', (tester) async {
    await tester.pumpWidget(const CashFlowApp());
    await tester.pump();

    expect(find.text('CashFlow'), findsOneWidget);
    expect(find.text('Add a transaction'), findsOneWidget);
    expect(find.text('Amount (৳)'), findsOneWidget);
    expect(find.text('Description'), findsOneWidget);
    expect(find.text('Category'), findsOneWidget);
    expect(find.text('Filter by type'), findsOneWidget);
  });
}
