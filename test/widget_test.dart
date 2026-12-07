import 'package:cashflow/main.dart';
import 'package:cashflow/project/app_pages/auth_page.dart';
import 'package:cashflow/project/app_pages/transactions_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  testWidgets('CashFlow opens on login', (tester) async {
    await tester.pumpWidget(const CashFlowApp());
    await tester.pumpAndSettle();

    expect(find.byType(AuthPage), findsOneWidget);
    expect(find.byType(TransactionsPage), findsNothing);
  });

  testWidgets('Dashboard displays the transaction form', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: TransactionsPage()));
    await tester.pumpAndSettle();

    expect(find.text('Add a transaction'), findsOneWidget);
    expect(find.text('Amount (৳)'), findsOneWidget);
    expect(find.text('Description'), findsOneWidget);
    expect(find.text('Category'), findsOneWidget);
  });
}
