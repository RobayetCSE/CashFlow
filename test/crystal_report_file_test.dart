import 'dart:convert';
import 'dart:io';

import 'package:cashflow/project/app_services/crystal_report_file.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('converts an older backend report into typed Crystal XML', () {
    final xml = utf8.decode(crystalXmlFromRows([
      {
        'date': '2026-11-02',
        'type': 'expense',
        'category_name': 'Food & drinks',
        'amount': 1e-7,
        'description': 'ভাত <ডাল>\u0000',
      },
    ]));

    expect(xml, contains('<date>2026-11-02T00:00:00</date>'));
    expect(xml, contains('<amount>0.0000001</amount>'));
    expect(xml, contains('<category_name>Food &amp; drinks</category_name>'));
    expect(xml, contains('<description>ভাত &lt;ডাল&gt;�</description>'));
  });

  test('saves repeated exports under separate names', () async {
    final folder = await Directory.systemTemp.createTemp('cashflow-crystal-');
    addTearDown(() => folder.delete(recursive: true));

    final first = await saveCrystalXml(folder, '2026-11', utf8.encode('first'));
    final second =
        await saveCrystalXml(folder, '2026-11', utf8.encode('second'));

    expect(first.path, endsWith('/cashflow-2026-11.xml'));
    expect(second.path, endsWith('/cashflow-2026-11-1.xml'));
    expect(await first.readAsString(), 'first');
    expect(await second.readAsString(), 'second');
  });
}
