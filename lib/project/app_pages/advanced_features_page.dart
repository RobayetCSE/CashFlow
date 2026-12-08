import 'dart:convert';
import 'dart:math' as math;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import '../app_services/auth_service.dart';

/// Lightweight on-device trained linear regression for next month's expense.
/// With fewer than 3 months of history, does not invent a prediction.
class ExpensePredictor {
  static double? predict(List<dynamic> history) {
    final rows = history.cast<Map<String, dynamic>>();
    if (rows.length < 3) return null;
    final n = rows.length;
    final values = rows.map((e) => (e['expense'] as num).toDouble()).toList();
    final xMean = (n - 1) / 2.0;
    final yMean = values.reduce((a, b) => a + b) / n;
    var covariance = 0.0;
    var variance = 0.0;
    for (var i = 0; i < n; i++) {
      covariance += (i - xMean) * (values[i] - yMean);
      variance += math.pow(i - xMean, 2).toDouble();
    }
    final slope = variance == 0 ? 0.0 : covariance / variance;
    return math.max(0, yMean + slope * (n - xMean)).toDouble();
  }
}

class AdvancedFeaturesPage extends StatefulWidget {
  const AdvancedFeaturesPage({super.key});
  @override
  State<AdvancedFeaturesPage> createState() => _AdvancedFeaturesPageState();
}

class _AdvancedFeaturesPageState extends State<AdvancedFeaturesPage> {
  Map<String, dynamic>? insights;
  Map<String, dynamic>? report;
  String? error;
  String? aiAnswer;
  bool loading = false;
  bool asking = false;
  final questionController = TextEditingController();
  final monthController = TextEditingController(text: DateTime.now().toIso8601String().substring(0, 7));

  @override
  void initState() { super.initState(); refresh(); }
  @override
  void dispose() { questionController.dispose(); monthController.dispose(); super.dispose(); }

  Uri url(String path, [Map<String, String>? params]) =>
      Uri.parse('$apiBaseUrl/feature/$path').replace(queryParameters: params);

  Future<Map<String, dynamic>> get(String path, [Map<String, String>? query]) async {
    final response = await http.get(url(path, query), headers: await AuthService.authHeaders());
    final data = jsonDecode(response.body) as Map<String, dynamic>;
    if (response.statusCode != 200) throw Exception(data['error'] ?? 'Request failed');
    return data;
  }

  Future<void> refresh() async {
    setState(() { loading = true; error = null; });
    try {
      final a = await get('insights');
      final b = await get('report', {'month': monthController.text.trim()});
      if (mounted) setState(() { insights = a; report = b; });
    } catch (e) { if (mounted) setState(() => error = e.toString()); }
    finally { if (mounted) setState(() => loading = false); }
  }

  Future<void> askAi() async {
    if (questionController.text.trim().isEmpty) return;
    setState(() { asking = true; aiAnswer = null; });
    try {
      final response = await http.post(url('ai'),
        headers: await AuthService.authHeaders(),
        body: jsonEncode({'question': questionController.text.trim()}));
      final data = jsonDecode(response.body) as Map<String, dynamic>;
      if (mounted) {
        setState(() => aiAnswer = response.statusCode == 200
          ? (data['answer'] as String) : 'AI unavailable: ${data['error']}');
      }
    } catch (e) { if (mounted) setState(() => aiAnswer = 'AI error: $e'); }
    finally { if (mounted) setState(() => asking = false); }
  }

  Future<void> copyCsv() async {
    try {
      final response = await http.get(url('report.csv', {'month': monthController.text.trim()}),
          headers: await AuthService.authHeaders());
      if (response.statusCode != 200) throw Exception('CSV export failed');
      await Clipboard.setData(ClipboardData(text: response.body));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('CSV report copied. Paste into LibreOffice and save as CSV.')));
      }
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final totals = insights?['totals'] as Map<String, dynamic>?;
    final history = (insights?['monthly'] as List<dynamic>?) ?? [];
    final predicted = ExpensePredictor.predict(history);
    final reportTotals = report?['totals'] as Map<String, dynamic>?;
    return Scaffold(
      appBar: AppBar(title: const Text('CashFlow Advanced Features')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (loading) const LinearProgressIndicator(),
        if (error != null) Text(error!, style: const TextStyle(color: Colors.red)),
        Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(
          crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('1. On-device ML — Expense Prediction', style: TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            Text(predicted == null ? 'Add transactions in at least 3 different months to train the prediction model.'
                : 'Predicted expense for next month: ${predicted.toStringAsFixed(2)}'),
            Text('Training months: ${history.length} | Algorithm: linear regression trained on this device.'),
            if (totals != null) Text('All-time expenses: ${totals['expense']}'),
            const Text('Educational estimate only; trend and data quality affect accuracy.'),
          ]))),
        Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(
          crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('2. Transaction Report (CSV)', style: TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
            const Text('Use YYYY-MM, e.g. 2026-11'),
            TextField(controller: monthController, decoration: const InputDecoration(labelText: 'Report month')),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              ElevatedButton(onPressed: loading ? null : refresh, child: const Text('Generate report')),
              OutlinedButton(onPressed: copyCsv, child: const Text('Copy CSV report')),
            ]),
            if (reportTotals != null) ...[
              Text('Income: ${reportTotals['income']}'),
              Text('Expense: ${reportTotals['expense']}'),
              Text('Balance: ${reportTotals['balance']}'),
              Text('Transactions: ${reportTotals['count']}'),
            ],
            const Text('CSV reporting is NOT SAP Crystal Reports.'),
          ]))),
        Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(
          crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('3. Generative AI Budget Assistant', style: TextStyle(fontSize: 19, fontWeight: FontWeight.bold)),
            const Text('Requires a configured AI provider API key on the backend. Only aggregate totals are sent.'),
            TextField(controller: questionController, maxLines: 2,
              decoration: const InputDecoration(labelText: 'Ask a budgeting question')),
            const SizedBox(height: 8),
            ElevatedButton(onPressed: asking ? null : askAi,
              child: Text(asking ? 'Thinking...' : 'Ask AI')),
            if (aiAnswer != null) SelectableText(aiAnswer!),
          ]))),
        const Card(child: ListTile(title: Text('4. GitHub Actions CI'),
          subtitle: Text('Runs Flutter tests, backend tests and the Docker health check.'))),
      ]),
    );
  }
}
