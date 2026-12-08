import 'dart:convert';
import 'dart:io';
import 'dart:typed_data';

// Older CashFlow backends expose the authenticated JSON report only.
Uint8List crystalXmlFromRows(List<dynamic> rows) {
  final xml = StringBuffer(
    '<?xml version="1.0" encoding="utf-8"?>\n<CashFlow>\n',
  );
  for (final row in rows.cast<Map<String, dynamic>>()) {
    xml.writeln('  <Transactions>');
    for (final field in [
      'date',
      'type',
      'category_name',
      'amount',
      'description',
    ]) {
      final value = switch (field) {
        'date' => '${row[field]}T00:00:00',
        'amount' => _decimal(row[field] as num),
        _ => row[field]?.toString() ?? '',
      };
      xml.writeln('    <$field>${_xmlText(value)}</$field>');
    }
    xml.writeln('  </Transactions>');
  }
  xml.writeln('</CashFlow>');
  return utf8.encode(xml.toString());
}

String _xmlText(String value) =>
    String.fromCharCodes(
          value.runes.map((code) {
            final valid =
                code == 9 ||
                code == 10 ||
                code == 13 ||
                (code >= 0x20 && code <= 0xD7FF) ||
                (code >= 0xE000 && code <= 0xFFFD) ||
                code >= 0x10000;
            return valid ? code : 0xFFFD;
          }),
        )
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('\r', '&#13;');

String _decimal(num value) {
  final parts = value.toString().split('e');
  if (parts.length == 1) return parts.first;
  final coefficient = parts.first.split('.');
  final digits = coefficient.join();
  final position = coefficient.first.length + int.parse(parts.last);
  if (position <= 0) return '0.${'0' * -position}$digits';
  if (position >= digits.length) return digits.padRight(position, '0');
  return '${digits.substring(0, position)}.${digits.substring(position)}';
}

Future<File> saveCrystalXmlToDownloads(String month, Uint8List bytes) async {
  final home = Platform.environment['HOME'];
  var downloads = '';
  try {
    final result = await Process.run('xdg-user-dir', ['DOWNLOAD']);
    if (result.exitCode == 0) downloads = (result.stdout as String).trim();
  } on ProcessException {
    // Minimal Ubuntu installations can lack xdg-user-dir.
  }
  if (!downloads.startsWith('/') || downloads == home) {
    if (home == null || home.isEmpty) {
      throw StateError('Downloads directory is unavailable.');
    }
    downloads = '$home/Downloads';
  }
  return saveCrystalXml(Directory(downloads), month, bytes);
}

Future<File> saveCrystalXml(
  Directory directory,
  String month,
  Uint8List bytes,
) async {
  await directory.create(recursive: true);
  for (var copy = 0; ; copy++) {
    final suffix = copy == 0 ? '' : '-$copy';
    final file = File('${directory.path}/cashflow-$month$suffix.xml');
    try {
      await file.create(exclusive: true);
    } on PathExistsException {
      continue;
    }
    try {
      return await file.writeAsBytes(bytes, flush: true);
    } on FileSystemException {
      await file.delete();
      rethrow;
    }
  }
}
