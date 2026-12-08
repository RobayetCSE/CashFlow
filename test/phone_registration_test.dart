import 'dart:convert';

import 'package:cashflow/project/app_pages/auth_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('registration submits only after email and phone verification', (
    tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(900, 1200));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    SharedPreferences.setMockInitialValues({});
    var registered = false;
    final fixture = MockClient((request) async {
      final route = request.url.path.split('/').last;
      final data = request.body.isEmpty
          ? <String, dynamic>{}
          : jsonDecode(request.body) as Map<String, dynamic>;
      switch (route) {
        case 'check-username':
          return http.Response('{"available":true}', 200);
        case 'send-otp':
          return http.Response('{}', 200);
        case 'verify-otp':
          return http.Response(
            '{"verified":true,"phoneRequired":true,"emailProof":"email-fixture"}',
            200,
          );
        case 'send-phone-otp':
          expect(data['emailProof'], 'email-fixture');
          expect(data['phone'], '+12025550123');
          return http.Response('{"challenge":"challenge-fixture"}', 200);
        case 'verify-phone-otp':
          expect(data['challenge'], 'challenge-fixture');
          expect(data['code'], '654321');
          return http.Response('{"proof":"phone-fixture"}', 200);
        case 'register':
          expect(data['phoneProof'], 'phone-fixture');
          registered = true;
          return http.Response('{}', 201);
        case 'login':
          return http.Response('{"token":"test-token"}', 200);
        default:
          return http.Response('{"data":[]}', 200);
      }
    });

    Future<void> fill(String label, String value) async {
      final field = find.widgetWithText(TextFormField, label);
      await tester.ensureVisible(field);
      await tester.enterText(field, value);
      await tester.pumpAndSettle();
    }

    Future<void> tap(String label) async {
      final button = find.text(label);
      await tester.ensureVisible(button);
      await tester.tap(button);
      await tester.pumpAndSettle();
    }

    await http.runWithClient(() async {
      await tester.pumpWidget(const MaterialApp(home: AuthPage()));
      await tap("Don't have an account? Register");
      await fill('Username', 'newuser');
      await tester.pump(const Duration(milliseconds: 600));
      await fill('Email', 'test@example.com');
      await fill('Password', 'fixture-password');
      await tap('Send OTP');
      await fill('Enter 6-digit OTP', '123456');
      await tap('Verify OTP');
      await tap('Register');
      expect(registered, isFalse);
      await fill('Phone (+country code)', '+12025550123');
      await tap('Send SMS code');
      await fill('SMS code', '654321');
      await tap('Verify SMS code');
      expect(find.text('Phone verified.'), findsOneWidget);
      await tap('Register');
      expect(registered, isTrue);
      expect(find.text('Advanced features'), findsOneWidget);
    }, () => fixture);
  });
}
