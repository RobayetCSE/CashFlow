'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { asCsv, monthly, totals } = require('./feature_routes');
test('report CSV escapes potentially dangerous quotes', () => {
  const csv = asCsv([{ date: '2026-11-01', type: 'expense', category_name: 'Food', amount: 10, description: 'A "quoted" entry' }]);
  assert.match(csv, /"A ""quoted"" entry"/);
});
test('monthly expenses accumulate by month', () => {
  const rows = [{ date: '2026-11-01', type: 'expense', amount: 30 }, { date: '2026-11-02', type: 'expense', amount: 12 }, { date: '2026-11-02', type: 'income', amount: 70 }];
  assert.equal(monthly(rows)[0].expense, 42);
  assert.equal(totals(rows).balance, 28);
});
