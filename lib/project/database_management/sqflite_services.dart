import 'dart:async';
import 'dart:convert';

import 'package:path/path.dart' as p;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:sqflite/sqflite.dart';

import '../classes/input_model.dart';

abstract class DB {
  static Database? _db;
  static int get _version => 2;

  static Future<void> _onConfigure(Database db) async {
    await db.execute('PRAGMA foreign_keys = ON');
  }

  static Future<void> init() async {
    if (_db != null) {
      return;
    }
    try {
      var databasesPath = await getDatabasesPath();
      String _path = p.join(databasesPath, 'money_crud.db');
      _db = await openDatabase(
        _path,
        version: _version,
        onConfigure: _onConfigure,
        onCreate: _onCreate,
        onUpgrade: _onUpgrade,
      );
    } catch (ex) {
      print(ex);
    }
  }

  static Future<void> _onCreate(Database db, int version) async {
    await db.transaction((txn) async {
      await txn.execute('''
        CREATE TABLE category (
          category_id INTEGER PRIMARY KEY AUTOINCREMENT,
          category_name TEXT NOT NULL,
          category_type TEXT NOT NULL,
          parent_category_id INTEGER NULL,
          FOREIGN KEY (parent_category_id) REFERENCES category(category_id)
        )
      ''');

      await txn.execute('''
        CREATE TABLE input (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          category_id INTEGER NOT NULL,
          description TEXT,
          transaction_datetime TEXT NOT NULL,
          FOREIGN KEY (category_id) REFERENCES category(category_id)
        )
      ''');

      await _seedCategoriesFromSharedPreferences(txn);
    });
  }

  static Future<void> _onUpgrade(Database db, int oldVersion, int newVersion) async {
    if (oldVersion < 2) {
      await _migrateV1ToV2(db);
    }
  }

  static String _normalizeType(String? type) {
    final raw = (type ?? 'expense').trim();
    if (raw.toLowerCase() == 'income') return 'income';
    return 'expense';
  }

  static String _normalizeCategoryName(String? value) {
    final trimmed = (value ?? '').trim();
    return trimmed;
  }

  static String _legacyCategoryKey(String type, String categoryName, [int? parentCategoryId]) {
    final normalizedType = _normalizeType(type);
    final normalizedName = _normalizeCategoryName(categoryName);
    final parentKey = parentCategoryId ?? -1;
    return '${normalizedType}|$normalizedName|$parentKey';
  }

  static String _safeDateTimeValue(String? date, String? time, String? transactionDatetime) {
    if (transactionDatetime != null && transactionDatetime.trim().isNotEmpty) {
      final candidate = transactionDatetime.trim();
      if (DateTime.tryParse(candidate.replaceFirst(' ', 'T')) != null ||
          DateTime.tryParse(candidate) != null) {
        return candidate;
      }
    }

    final safeDate = (date ?? '').trim();
    final safeTime = (time ?? '').trim();
    if (safeDate.isEmpty && safeTime.isEmpty) {
      return DateTime.now().toString();
    }

    final datePart = safeDate.isNotEmpty ? safeDate : '1970-01-01';
    final timePart = safeTime.isNotEmpty ? safeTime : '00:00:00';

    String normalizedDate = datePart;
    if (datePart.contains('/')) {
      final pieces = datePart.split('/');
      if (pieces.length == 3) {
        normalizedDate = '${pieces[2]}-${pieces[1].padLeft(2, '0')}-${pieces[0].padLeft(2, '0')}';
      }
    }

    final candidate = '$normalizedDate $timePart';
    if (DateTime.tryParse(candidate.replaceFirst(' ', 'T')) != null ||
        DateTime.tryParse(candidate) != null) {
      return candidate;
    }

    return DateTime.now().toString();
  }

  static Future<int> _getOrCreateCategory(
    DatabaseExecutor db, {
    required String categoryName,
    required String categoryType,
    int? parentCategoryId,
  }) async {
    final cleanName = _normalizeCategoryName(categoryName);
    if (cleanName.isEmpty) {
      throw ArgumentError('Category name cannot be empty');
    }

    final existing = await db.query(
      'category',
      columns: ['category_id'],
      where: 'category_name = ? AND category_type = ? AND COALESCE(parent_category_id, -1) = ?',
      whereArgs: [cleanName, categoryType, parentCategoryId ?? -1],
    );

    if (existing.isNotEmpty) {
      return existing.first['category_id'] as int;
    }

    final insertedId = await db.insert(
      'category',
      {
        'category_name': cleanName,
        'category_type': categoryType,
        'parent_category_id': parentCategoryId,
      },
      conflictAlgorithm: ConflictAlgorithm.ignore,
    );

    if (insertedId != 0) {
      return insertedId;
    }

    final fallback = await db.query(
      'category',
      columns: ['category_id'],
      where: 'category_name = ? AND category_type = ? AND COALESCE(parent_category_id, -1) = ?',
      whereArgs: [cleanName, categoryType, parentCategoryId ?? -1],
    );

    if (fallback.isNotEmpty) {
      return fallback.first['category_id'] as int;
    }

    throw StateError('Unable to create category: $cleanName');
  }

  static Future<int> _resolveCategoryId(
    DatabaseExecutor db, {
    required String? categoryName,
    required String? parentCategoryName,
    required String type,
  }) async {
    final cleanCategoryName = _normalizeCategoryName(categoryName);
    if (cleanCategoryName.isEmpty) {
      return -1;
    }

    final normalizedType = _normalizeType(type);
    if (parentCategoryName != null && parentCategoryName.trim().isNotEmpty) {
      final parentClean = _normalizeCategoryName(parentCategoryName);
      final parentResult = await db.query(
        'category',
        columns: ['category_id'],
        where: 'category_name = ? AND category_type = ? AND parent_category_id IS NULL',
        whereArgs: [parentClean, normalizedType],
      );

      int? parentId;
      if (parentResult.isNotEmpty) {
        parentId = parentResult.first['category_id'] as int;
      }

      final result = await db.query(
        'category',
        columns: ['category_id'],
        where: 'category_name = ? AND category_type = ? AND COALESCE(parent_category_id, -1) = ?',
        whereArgs: [cleanCategoryName, normalizedType, parentId ?? -1],
      );

      if (result.isNotEmpty) {
        return result.first['category_id'] as int;
      }
    }

    final result = await db.query(
      'category',
      columns: ['category_id'],
      where: 'category_name = ? AND category_type = ?',
      whereArgs: [cleanCategoryName, normalizedType],
    );

    if (result.isNotEmpty) {
      return result.first['category_id'] as int;
    }

    return -1;
  }

  static Future<int> _ensureCategoryExists(
    DatabaseExecutor db, {
    required String? categoryName,
    required String? parentCategoryName,
    required String type,
  }) async {
    final resolvedId = await _resolveCategoryId(db, categoryName: categoryName, parentCategoryName: parentCategoryName, type: type);
    if (resolvedId != -1) {
      return resolvedId;
    }

    final cleanCategoryName = _normalizeCategoryName(categoryName);
    final normalizedType = _normalizeType(type);
    final parentClean = _normalizeCategoryName(parentCategoryName);

    int? parentId;
    if (parentClean.isNotEmpty) {
      final parentMatch = await db.query(
        'category',
        columns: ['category_id'],
        where: 'category_name = ? AND category_type = ? AND parent_category_id IS NULL',
        whereArgs: [parentClean, normalizedType],
      );
      if (parentMatch.isNotEmpty) {
        parentId = parentMatch.first['category_id'] as int;
      }
    }

    return _getOrCreateCategory(
      db,
      categoryName: cleanCategoryName,
      categoryType: normalizedType,
      parentCategoryId: parentId,
    );
  }

  static Future<void> _seedCategoriesFromSharedPreferences(DatabaseExecutor db) async {
    final prefs = await SharedPreferences.getInstance();

    final expenseParentNames = prefs.getStringList('parent expense item names') ?? <String>[];
    for (final parentName in expenseParentNames) {
      final cleanParentName = _normalizeCategoryName(parentName);
      if (cleanParentName.isEmpty) continue;
      final parentId = await _getOrCreateCategory(
        db,
        categoryName: cleanParentName,
        categoryType: 'expense',
        parentCategoryId: null,
      );

      final rawItems = prefs.getStringList(cleanParentName) ?? <String>[];
      for (final rawItem in rawItems) {
        final decoded = jsonDecode(rawItem);
        final childName = _normalizeCategoryName(decoded['text']);
        if (childName.isEmpty) continue;
        await _getOrCreateCategory(
          db,
          categoryName: childName,
          categoryType: 'expense',
          parentCategoryId: parentId,
        );
      }
    }

    final incomeItems = prefs.getStringList('income items') ?? <String>[];
    for (final rawItem in incomeItems) {
      final decoded = jsonDecode(rawItem);
      final incomeName = _normalizeCategoryName(decoded['text']);
      if (incomeName.isEmpty) continue;
      await _getOrCreateCategory(
        db,
        categoryName: incomeName,
        categoryType: 'income',
        parentCategoryId: null,
      );
    }
  }

  static Future<void> _migrateV1ToV2(Database db) async {
    await db.transaction((txn) async {
      final tables = await txn.query(
        'sqlite_master',
        columns: ['name'],
        where: "type = 'table' AND name NOT LIKE 'sqlite_%'",
      );
      final tableNames = tables.map((row) => row['name'] as String).toList();
      final hasCategoryTable = tableNames.contains('category');

      if (!hasCategoryTable) {
        await txn.execute('''
          CREATE TABLE category (
            category_id INTEGER PRIMARY KEY AUTOINCREMENT,
            category_name TEXT NOT NULL,
            category_type TEXT NOT NULL,
            parent_category_id INTEGER NULL,
            FOREIGN KEY (parent_category_id) REFERENCES category(category_id)
          )
        ''');
      }

      final hasOldInputTable = tableNames.contains('input');
      if (!hasOldInputTable) {
        await txn.execute('''
          CREATE TABLE input (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            type TEXT NOT NULL,
            amount REAL NOT NULL,
            category_id INTEGER NOT NULL,
            description TEXT,
            transaction_datetime TEXT NOT NULL,
            FOREIGN KEY (category_id) REFERENCES category(category_id)
          )
        ''');
        return;
      }

      await txn.execute('ALTER TABLE input RENAME TO input_old');

      await txn.execute('''
        CREATE TABLE input (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          type TEXT NOT NULL,
          amount REAL NOT NULL,
          category_id INTEGER NOT NULL,
          description TEXT,
          transaction_datetime TEXT NOT NULL,
          FOREIGN KEY (category_id) REFERENCES category(category_id)
        )
      ''');

      final prefs = await SharedPreferences.getInstance();
      final parentNames = prefs.getStringList('parent expense item names') ?? <String>[];
      final categoryMap = <String, int>{};
      final childParentMap = <String, int>{};

      for (final parentName in parentNames) {
        final cleanParent = _normalizeCategoryName(parentName);
        if (cleanParent.isEmpty) continue;
        final parentId = await _getOrCreateCategory(
          txn,
          categoryName: cleanParent,
          categoryType: 'expense',
          parentCategoryId: null,
        );
        categoryMap[_legacyCategoryKey('expense', cleanParent, null)] = parentId;

        final items = prefs.getStringList(cleanParent) ?? <String>[];
        for (final rawItem in items) {
          final decoded = jsonDecode(rawItem);
          final childName = _normalizeCategoryName(decoded['text']);
          if (childName.isEmpty) continue;
          final childId = await _getOrCreateCategory(
            txn,
            categoryName: childName,
            categoryType: 'expense',
            parentCategoryId: parentId,
          );
          categoryMap[_legacyCategoryKey('expense', childName, parentId)] = childId;
          childParentMap[_legacyCategoryKey('expense', childName, null)] = parentId;
        }
      }

      final incomeStrings = prefs.getStringList('income items') ?? <String>[];
      for (final rawItem in incomeStrings) {
        final decoded = jsonDecode(rawItem);
        final incomeName = _normalizeCategoryName(decoded['text']);
        if (incomeName.isEmpty) continue;
        final incomeId = await _getOrCreateCategory(
          txn,
          categoryName: incomeName,
          categoryType: 'income',
          parentCategoryId: null,
        );
        categoryMap[_legacyCategoryKey('income', incomeName, null)] = incomeId;
      }

      final oldRows = await txn.query('input_old');
      for (final row in oldRows) {
        final oldType = _normalizeType((row['type'] as String?));
        final oldCategory = _normalizeCategoryName(row['category'] as String?);
        final oldDescription = row['description'] as String?;
        final oldAmount = row['amount'] as num? ?? 0;
        final oldDate = row['date'] as String?;
        final oldTime = row['time'] as String?;

        if (oldCategory.isEmpty) {
          continue;
        }

        final parentCategoryId = childParentMap[_legacyCategoryKey(oldType, oldCategory, null)] ??
            childParentMap[_legacyCategoryKey(oldType, oldCategory, -1)];

        final resolvedId = categoryMap[_legacyCategoryKey(oldType, oldCategory, parentCategoryId)] ??
            categoryMap[_legacyCategoryKey(oldType, oldCategory, null)] ??
            await _getOrCreateCategory(
              txn,
              categoryName: oldCategory,
              categoryType: oldType,
              parentCategoryId: parentCategoryId,
            );

        final transactionDateTime = _safeDateTimeValue(oldDate, oldTime, null);

        await txn.insert(
          'input',
          {
            'id': row['id'],
            'type': oldType,
            'amount': oldAmount,
            'category_id': resolvedId,
            'description': oldDescription,
            'transaction_datetime': transactionDateTime,
          },
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }

      final integrity = await txn.rawQuery('PRAGMA foreign_key_check');
      if (integrity.isNotEmpty) {
        throw StateError('Foreign key integrity check failed after migration: $integrity');
      }

      await txn.execute('DROP TABLE input_old');
    });
  }

  static Future<List<InputModel>> inputModelList() async {
    List<Map<String, dynamic>> inputList = await _db!.rawQuery('''
      SELECT i.id,
             i.type,
             i.amount,
             i.category_id,
             c.category_name AS category,
             c.parent_category_id,
             p.category_name AS parent_category,
             i.description,
             i.transaction_datetime,
             substr(i.transaction_datetime, 1, 10) AS date,
             substr(i.transaction_datetime, 12, 5) AS time
      FROM input i
      LEFT JOIN category c ON c.category_id = i.category_id
      LEFT JOIN category p ON p.category_id = c.parent_category_id
      ORDER BY i.id DESC
    ''');
    return inputList.map((item) => InputModel.fromMap(item)).toList();
  }

  static Future<int> insert(InputModel model) async {
    if (_db == null) {
      await init();
    }

    final type = _normalizeType(model.type);
    int? categoryId = model.categoryId;

    if (categoryId == null && (model.category != null && model.category!.trim().isNotEmpty)) {
      categoryId = await _ensureCategoryExists(
        _db!,
        categoryName: model.category,
        parentCategoryName: model.parentCategory,
        type: type,
      );
    }

    if (categoryId == null) {
      throw ArgumentError('Transaction category_id is required');
    }

    final payload = {
      'type': type,
      'amount': model.amount ?? 0,
      'category_id': categoryId,
      'description': model.description,
      'transaction_datetime': _safeDateTimeValue(model.date, model.time, model.transactionDatetime),
    };

    if (model.id != null) {
      payload['id'] = model.id;
    }

    return await _db!.insert(
      'input',
      payload,
      conflictAlgorithm: ConflictAlgorithm.replace,
    );
  }

  static Future<int> update(InputModel model) async {
    if (model.id == null) {
      return insert(model);
    }

    final type = _normalizeType(model.type);
    int? categoryId = model.categoryId;

    if (categoryId == null && (model.category != null && model.category!.trim().isNotEmpty)) {
      categoryId = await _ensureCategoryExists(
        _db!,
        categoryName: model.category,
        parentCategoryName: model.parentCategory,
        type: type,
      );
    }

    if (categoryId == null) {
      throw ArgumentError('Transaction category_id is required for update');
    }

    return await _db!.update(
      'input',
      {
        'type': type,
        'amount': model.amount ?? 0,
        'category_id': categoryId,
        'description': model.description,
        'transaction_datetime': _safeDateTimeValue(model.date, model.time, model.transactionDatetime),
      },
      where: 'id = ?',
      whereArgs: [model.id],
    );
  }

  static Future<int> delete(int id) async =>
      await _db!.delete('input', where: 'id = ?', whereArgs: [id]);

  static Future<int> deleteAll() async => await _db!.delete('input');
}
