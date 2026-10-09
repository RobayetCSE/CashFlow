import 'dart:ui';

class InputModel {
  int? id;
  String? type;
  double? amount;
  int? categoryId;
  String? category;
  String? parentCategory;
  String? description;
  String? date;
  String? time;
  String? transactionDatetime;
  Color? color;

  InputModel({
    this.id,
    this.type,
    this.amount,
    this.categoryId,
    this.category,
    this.parentCategory,
    this.description,
    this.date,
    this.time,
    this.transactionDatetime,
    this.color,
  });

  Map<String, dynamic> toMap() {
    Map<String, dynamic> map = {
      'id': id,
      'type': type,
      'amount': amount,
      'category_id': categoryId,
      'category': category,
      'parent_category': parentCategory,
      'description': description,
      'date': date,
      'time': time,
      'transaction_datetime': transactionDatetime,
    };
    if (id != null) {
      map['id'] = id;
    }
    return map;
  }

  static InputModel fromMap(Map<String, dynamic> map) {
    final fallbackDate = map['date'] as String? ?? '';
    final fallbackTime = map['time'] as String? ?? '';
    final transactionDatetime =
        (map['transaction_datetime'] as String?) ??
            (fallbackDate.isNotEmpty || fallbackTime.isNotEmpty
                ? '$fallbackDate $fallbackTime'.trim()
                : null);

    return InputModel(
      id: map['id'],
      type: map['type'],
      amount: map['amount'] is int ? (map['amount'] as int).toDouble() : map['amount'] as double?,
      categoryId: map['category_id'],
      category: map['category'] ?? map['category_name'] ?? map['category'],
      parentCategory: map['parent_category'],
      description: map['description'],
      date: map['date'] ?? (transactionDatetime != null ? transactionDatetime.split(' ').first : null),
      time: map['time'] ?? (transactionDatetime != null && transactionDatetime.split(' ').length > 1 ? transactionDatetime.split(' ').last : null),
      transactionDatetime: transactionDatetime,
    );
  }
}
