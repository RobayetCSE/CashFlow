import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import '../app_services/auth_service.dart';
import 'auth_page.dart';
import 'transaction_features.dart';

// Override at launch when the API is not on localhost:
// flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api
const String apiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: 'http://localhost:3000/api',
);
const int pageSize = 10;

class TransactionCategory {
  const TransactionCategory({
    required this.id,
    required this.name,
    required this.type,
  });

  final int id;
  final String name;
  final String type;

  factory TransactionCategory.fromJson(Map<String, dynamic> json) {
    return TransactionCategory(
      id: (json['category_id'] as num).toInt(),
      name: json['category_name'] as String,
      type: json['type'] as String,
    );
  }
}

class CashTransaction {
  const CashTransaction({
    required this.id,
    required this.categoryId,
    required this.categoryName,
    required this.type,
    required this.amount,
    required this.description,
    required this.date,
  });

  final int id;
  final int categoryId;
  final String categoryName;
  final String type;
  final double amount;
  final String description;
  final String date;

  factory CashTransaction.fromJson(Map<String, dynamic> json) {
    return CashTransaction(
      id: (json['transaction_id'] as num).toInt(),
      categoryId: (json['category_id'] as num).toInt(),
      categoryName: json['category_name'] as String? ?? 'Uncategorised',
      type: json['type'] as String,
      amount: (json['amount'] as num).toDouble(),
      description: json['description'] as String? ?? '',
      date: json['date'] as String,
    );
  }
}

class TransactionsPage extends StatefulWidget {
  const TransactionsPage({super.key});

  @override
  State<TransactionsPage> createState() => _TransactionsPageState();
}

class _TransactionsPageState extends State<TransactionsPage> {
  final _formKey = GlobalKey<FormState>();
  final _amountController = TextEditingController();
  final _descriptionController = TextEditingController();
  final _dateController = TextEditingController(
    text: DateTime.now().toIso8601String().substring(0, 10),
  );

  List<CashTransaction> _transactions = [];
  List<TransactionCategory> _categories = [];
  int _page = 1;
  int _totalPages = 1;
  int _totalTransactions = 0;
  String _transactionType = 'expense';
  String _filterType = 'all';
  int? _categoryId;
  CashTransaction? _editingTransaction;
  bool _loading = false;
  bool _saving = false;
  String? _error;

  List<TransactionCategory> get _formCategories => _categories
      .where((category) => category.type == _transactionType)
      .toList();

  double get _incomeTotal => _transactions
      .where((item) => item.type == 'income')
      .fold(0, (sum, item) => sum + item.amount);

  double get _expenseTotal => _transactions
      .where((item) => item.type == 'expense')
      .fold(0, (sum, item) => sum + item.amount);

  @override
  void initState() {
    super.initState();
    _initialise();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descriptionController.dispose();
    _dateController.dispose();
    super.dispose();
  }

  Uri _uri(String path, [Map<String, String>? query]) =>
      Uri.parse('$apiBaseUrl$path').replace(queryParameters: query);

  Future<void> _initialise() async {
    await _loadCategories();
    await _loadTransactions(page: 1);
  }

  Future<void> _loadCategories() async {
    try {
      final response = await http
          .get(
            _uri('/categories'),
            headers: await AuthService.authHeaders(),
          )
          .timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        throw Exception('Could not load categories (${response.statusCode}).');
      }
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      final items = (decoded['data'] as List<dynamic>)
          .map((item) =>
              TransactionCategory.fromJson(item as Map<String, dynamic>))
          .toList();
      if (!mounted) return;
      setState(() {
        _categories = items;
        if (_formCategories.isNotEmpty) {
          _categoryId = _formCategories.first.id;
        }
      });
    } catch (error) {
      if (mounted) {
        setState(() => _error =
            'Cannot connect to the API. Start the backend, then tap Retry.\n$error');
      }
    }
  }

  Future<void> _loadTransactions({required int page}) async {
    if (_loading) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final query = <String, String>{'page': '$page', 'limit': '$pageSize'};
      if (_filterType != 'all') query['type'] = _filterType;
      final response = await http
          .get(
            _uri('/transactions', query),
            headers: await AuthService.authHeaders(),
          )
          .timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        final message =
            (jsonDecode(response.body) as Map<String, dynamic>)['error'];
        throw Exception(message ?? 'Request failed (${response.statusCode}).');
      }
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      final rows = (decoded['data'] as List<dynamic>)
          .map((item) => CashTransaction.fromJson(item as Map<String, dynamic>))
          .toList();
      if (!mounted) return;
      setState(() {
        _transactions = rows;
        _page = (decoded['page'] as num).toInt();
        _totalPages = (decoded['totalPages'] as num).toInt();
        _totalTransactions = (decoded['total'] as num).toInt();
      });
    } catch (error) {
      if (mounted) {
        setState(() => _error =
            'Unable to load transactions. Check that the CashFlow API is running at $apiBaseUrl.\n$error');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _populateFormForEditing(CashTransaction transaction) {
    setState(() {
      _editingTransaction = transaction;
      _transactionType = transaction.type;
      _amountController.text = transaction.amount.toString();
      _descriptionController.text = transaction.description;
      _dateController.text = transaction.date;
      _categoryId = transaction.categoryId;
    });
  }

  Future<void> _saveTransaction() async {
    if (!_formKey.currentState!.validate()) return;
    if (_categoryId == null) {
      _showMessage('Please select a category.');
      return;
    }

    setState(() => _saving = true);
    try {
      final wasEditing = _editingTransaction != null;
      final payload = {
        'type': _transactionType,
        'amount': double.parse(_amountController.text.trim()),
        'description': _descriptionController.text.trim(),
        'date': _dateController.text,
        'category_id': _categoryId,
      };

      final Uri uri = _editingTransaction == null
          ? _uri('/transactions')
          : _uri('/transactions/${_editingTransaction!.id}');
      final headers = await AuthService.authHeaders();
      final future = _editingTransaction == null
          ? http.post(uri, headers: headers, body: jsonEncode(payload))
          : http.put(uri, headers: headers, body: jsonEncode(payload));

      final response = await future.timeout(const Duration(seconds: 8));
      if ((response.statusCode != 201 && _editingTransaction == null) ||
          (response.statusCode != 200 && _editingTransaction != null)) {
        final decoded = jsonDecode(response.body) as Map<String, dynamic>;
        throw Exception(decoded['error'] ?? 'Could not save transaction.');
      }

      _amountController.clear();
      _descriptionController.clear();
      _dateController.text = DateTime.now().toIso8601String().substring(0, 10);
      _editingTransaction = null;
      _showMessage(wasEditing
          ? 'Transaction updated successfully.'
          : 'Transaction saved successfully.');
      await _loadTransactions(page: 1);
    } catch (error) {
      _showMessage('Save failed: $error');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _deleteTransaction(CashTransaction transaction) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete transaction?'),
        content: Text(
            'Delete “${transaction.description}” (${transaction.amount.toStringAsFixed(2)})?'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel')),
          FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Delete')),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      final response = await http
          .delete(
            _uri('/transactions/${transaction.id}'),
            headers: await AuthService.authHeaders(),
          )
          .timeout(const Duration(seconds: 8));
      if (response.statusCode != 200) {
        throw Exception('Delete failed (${response.statusCode}).');
      }
      final targetPage =
          _page > 1 && _transactions.length == 1 ? _page - 1 : _page;
      await _loadTransactions(page: targetPage);
      _showMessage('Transaction deleted.');
    } catch (error) {
      _showMessage('Delete failed: $error');
    }
  }

  Future<void> _pickDate() async {
    final initial = DateTime.tryParse(_dateController.text) ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(2000),
      lastDate: DateTime(2100),
    );
    if (picked != null) {
      _dateController.text = picked.toIso8601String().substring(0, 10);
    }
  }

  void _showMessage(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _logout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Logout'),
        content: const Text('Are you sure you want to logout?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialogContext, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, true),
            child: const Text('Logout'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    await AuthService.logout();

    if (!mounted) return;

    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const AuthPage()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final balance = _incomeTotal - _expenseTotal;
    return Scaffold(
      appBar: AppBar(
        title: const Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('CashFlow'),
            Text('Personal income & expense tracker',
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.normal)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Refresh transactions',
            onPressed: _loading ? null : () => _loadTransactions(page: _page),
            icon: const Icon(Icons.refresh),
          ),
          IconButton(
            tooltip: 'Logout',
            onPressed: _logout,
            icon: const Icon(Icons.logout),
          ),
          const SizedBox(width: 8),
        ],
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 1000),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Wrap(spacing: 12, runSpacing: 12, children: [
                _summaryCard('Income on this page', _incomeTotal,
                    Icons.south_west, const Color(0xFF16794B)),
                _summaryCard('Expenses on this page', _expenseTotal,
                    Icons.north_east, const Color(0xFFC43D4B)),
                _summaryCard(
                    'Page balance',
                    balance,
                    Icons.account_balance_wallet_outlined,
                    balance >= 0
                        ? const Color(0xFF176B5B)
                        : const Color(0xFFC43D4B)),
              ]),
              const SizedBox(height: 20),
              Card(
                elevation: 0,
                color: Colors.white,
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Form(
                    key: _formKey,
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _editingTransaction == null
                                ? 'Add a transaction'
                                : 'Edit transaction',
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          const SizedBox(height: 14),
                          LayoutBuilder(builder: (context, constraints) {
                            final wide = constraints.maxWidth > 600;
                            final fieldWidth = wide
                                ? (constraints.maxWidth - 12) / 2
                                : constraints.maxWidth;
                            return Wrap(spacing: 12, runSpacing: 12, children: [
                              SizedBox(
                                  width: fieldWidth,
                                  child: TextFormField(
                                    key: const ValueKey('amount_field'),
                                    controller: _amountController,
                                    keyboardType:
                                        const TextInputType.numberWithOptions(
                                            decimal: true),
                                    decoration: const InputDecoration(
                                        labelText: 'Amount (৳)',
                                        prefixIcon:
                                            Icon(Icons.payments_outlined)),
                                    validator: (value) {
                                      final amount =
                                          double.tryParse((value ?? '').trim());
                                      if (amount == null || amount <= 0) {
                                        return 'Enter an amount greater than 0';
                                      }
                                      return null;
                                    },
                                  )),
                              SizedBox(
                                  width: fieldWidth,
                                  child: TextFormField(
                                    key: const ValueKey('description_field'),
                                    controller: _descriptionController,
                                    decoration: const InputDecoration(
                                        labelText: 'Description',
                                        prefixIcon: Icon(Icons.notes)),
                                    validator: (value) =>
                                        (value ?? '').trim().isEmpty
                                            ? 'Enter a description'
                                            : null,
                                  )),
                              SizedBox(
                                  width: fieldWidth,
                                  child: TextFormField(
                                    key: const ValueKey('date_field'),
                                    controller: _dateController,
                                    readOnly: true,
                                    onTap: _pickDate,
                                    decoration: const InputDecoration(
                                        labelText: 'Date',
                                        prefixIcon: Icon(Icons.calendar_month)),
                                  )),
                              SizedBox(
                                  width: fieldWidth,
                                  child: DropdownButtonFormField<String>(
                                    key: const ValueKey('type_dropdown'),
                                    initialValue: _transactionType,
                                    decoration: const InputDecoration(
                                        labelText: 'Transaction type',
                                        prefixIcon: Icon(Icons.swap_vert)),
                                    items: const [
                                      DropdownMenuItem(
                                          value: 'expense',
                                          child: Text('Expense')),
                                      DropdownMenuItem(
                                          value: 'income',
                                          child: Text('Income')),
                                    ],
                                    onChanged: (value) {
                                      if (value == null) return;
                                      setState(() {
                                        _transactionType = value;
                                        _categoryId = _formCategories.isEmpty
                                            ? null
                                            : _formCategories.first.id;
                                      });
                                    },
                                  )),
                              SizedBox(
                                  width: fieldWidth,
                                  child: DropdownButtonFormField<int>(
                                    key: const ValueKey('category_dropdown'),
                                    initialValue: _formCategories.any(
                                            (item) => item.id == _categoryId)
                                        ? _categoryId
                                        : null,
                                    decoration: const InputDecoration(
                                        labelText: 'Category',
                                        prefixIcon:
                                            Icon(Icons.category_outlined)),
                                    hint: const Text('Choose category'),
                                    items: _formCategories
                                        .map(
                                            (category) => DropdownMenuItem<int>(
                                                  value: category.id,
                                                  child: Text(category.name),
                                                ))
                                        .toList(),
                                    onChanged: (value) =>
                                        setState(() => _categoryId = value),
                                    validator: (value) => value == null
                                        ? 'Choose a category'
                                        : null,
                                  )),
                            ]);
                          }),
                          const SizedBox(height: 14),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              if (_editingTransaction != null)
                                TextButton.icon(
                                  onPressed: () {
                                    setState(() {
                                      _editingTransaction = null;
                                      _amountController.clear();
                                      _descriptionController.clear();
                                      _dateController.text = DateTime.now()
                                          .toIso8601String()
                                          .substring(0, 10);
                                      _categoryId = _formCategories.isEmpty
                                          ? null
                                          : _formCategories.first.id;
                                    });
                                  },
                                  icon: const Icon(Icons.close),
                                  label: const Text('Cancel edit'),
                                ),
                              const SizedBox(width: 8),
                              FilledButton.icon(
                                onPressed: _saving || _categories.isEmpty
                                    ? null
                                    : _saveTransaction,
                                icon: _saving
                                    ? const SizedBox(
                                        width: 18,
                                        height: 18,
                                        child: CircularProgressIndicator(
                                            strokeWidth: 2))
                                    : Icon(_editingTransaction == null
                                        ? Icons.add
                                        : Icons.save),
                                label: Text(_saving
                                    ? 'Saving…'
                                    : _editingTransaction == null
                                        ? 'Add transaction'
                                        : 'Update transaction'),
                              ),
                            ],
                          ),
                        ]),
                  ),
                ),
              ),
              const SizedBox(height: 20),
              Row(children: [
                Expanded(
                    child: Text('Transactions',
                        style: Theme.of(context).textTheme.titleLarge)),
                SizedBox(
                  width: 155,
                  child: DropdownButtonFormField<String>(
                    key: const ValueKey('filter_dropdown'),
                    initialValue: _filterType,
                    isExpanded: true,
                    decoration: const InputDecoration(
                        labelText: 'Filter by type',
                        contentPadding:
                            EdgeInsets.symmetric(horizontal: 12, vertical: 8)),
                    items: const [
                      DropdownMenuItem(value: 'all', child: Text('All types')),
                      DropdownMenuItem(
                          value: 'expense', child: Text('Expenses')),
                      DropdownMenuItem(value: 'income', child: Text('Income')),
                    ],
                    onChanged: (value) {
                      if (value == null) return;
                      setState(() => _filterType = value);
                      _loadTransactions(page: 1);
                    },
                  ),
                ),
              ]),
              const SizedBox(height: 8),
              if (_error != null)
                Card(
                  color: const Color(0xFFFFF2F0),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Row(children: [
                            Icon(Icons.cloud_off, color: Colors.red),
                            SizedBox(width: 8),
                            Text('Connection problem')
                          ]),
                          const SizedBox(height: 8),
                          SelectableText(_error!),
                          const SizedBox(height: 8),
                          OutlinedButton.icon(
                              onPressed: _initialise,
                              icon: const Icon(Icons.refresh),
                              label: const Text('Retry')),
                        ]),
                  ),
                ),
              if (_loading && _transactions.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(30),
                  child: Center(child: CircularProgressIndicator()),
                ),
              if (!_loading && _error == null && _transactions.isEmpty)
                const Card(
                  elevation: 0,
                  child: Padding(
                    padding: EdgeInsets.all(28),
                    child: Center(
                        child: Text(
                            'No transactions found. Add your first transaction above.')),
                  ),
                ),
              ..._transactions.map(_transactionTile),
              const SizedBox(height: 8),
              if (_error == null)
                Card(
                  elevation: 0,
                  child: Padding(
                    padding:
                        const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                    child: Row(children: [
                      Expanded(
                          child: Text(
                              '$_totalTransactions records  •  Page $_page of $_totalPages',
                              textAlign: TextAlign.center)),
                      IconButton(
                        tooltip: 'Previous page',
                        onPressed: _loading || _page <= 1
                            ? null
                            : () => _loadTransactions(page: _page - 1),
                        icon: const Icon(Icons.chevron_left),
                      ),
                      IconButton(
                        tooltip: 'Next page',
                        onPressed: _loading || _page >= _totalPages
                            ? null
                            : () => _loadTransactions(page: _page + 1),
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ]),
                  ),
                ),
              const SizedBox(height: 20),
              const Text(
                  'Tip: select a transaction and use the delete icon to remove a record.',
                  style: TextStyle(color: Colors.black54)),
            ],
          ),
        ),
      ),
    );
  }

  Widget _summaryCard(String title, double amount, IconData icon, Color color) {
    return SizedBox(
      width: 280,
      child: Card(
        elevation: 0,
        color: Colors.white,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(children: [
            CircleAvatar(
                backgroundColor: color.withValues(alpha: 0.12),
                child: Icon(icon, color: color)),
            const SizedBox(width: 12),
            Expanded(
                child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  Text(title, style: const TextStyle(color: Colors.black54)),
                  const SizedBox(height: 4),
                  Text('৳ ${amount.toStringAsFixed(2)}',
                      style: TextStyle(
                          fontSize: 19,
                          fontWeight: FontWeight.bold,
                          color: color)),
                ])),
          ]),
        ),
      ),
    );
  }

  Widget _transactionTile(CashTransaction transaction) {
    final income = transaction.type == 'income';
    final color = income ? const Color(0xFF16794B) : const Color(0xFFC43D4B);
    return Card(
      elevation: 0,
      color: Colors.white,
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: CircleAvatar(
          backgroundColor: color.withValues(alpha: 0.12),
          child:
              Icon(income ? Icons.south_west : Icons.north_east, color: color),
        ),
        title: Text(
          transaction.description.isEmpty
              ? transaction.categoryName
              : transaction.description,
          style: const TextStyle(fontWeight: FontWeight.w600),
        ),
        subtitle: Text('${transaction.categoryName}  •  ${transaction.date}'),
        trailing: Row(mainAxisSize: MainAxisSize.min, children: [
          Text(
              '${income ? '+' : '−'} ৳ ${transaction.amount.toStringAsFixed(2)}',
              style: TextStyle(color: color, fontWeight: FontWeight.bold)),
          IconButton(
            tooltip: 'Comments, likes, rating and uploads',
            onPressed: () => Navigator.push(context, MaterialPageRoute(
              builder: (_) => TransactionFeatures(transactionId: transaction.id,
                title: transaction.description.isEmpty ? transaction.categoryName : transaction.description))),
            icon: const Icon(Icons.forum_outlined),
          ),
          IconButton(
            tooltip: 'Edit transaction',
            onPressed: () => _populateFormForEditing(transaction),
            icon: const Icon(Icons.edit_outlined),
          ),
          IconButton(
            tooltip: 'Delete transaction',
            onPressed: () => _deleteTransaction(transaction),
            icon: const Icon(Icons.delete_outline),
          ),
        ]),
      ),
    );
  }
}
