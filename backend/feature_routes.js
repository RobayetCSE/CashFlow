'use strict';
// Additive CashFlow feature endpoints. All routes require a valid JWT and user-owned data.

function asCsv(rows) {
  const cols = ['date', 'type', 'category_name', 'amount', 'description'];
  const quote = (x) => {
    let value = String(x ?? '');
    if (/^[=+@\-\t\r]/.test(value)) value = "'" + value;
    return `"${value.replace(/"/g, '""')}"`;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((k) => quote(r[k])).join(','))].join('\r\n');
}

const xmlEntities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '\r': '&#13;' };
const decimalFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumSignificantDigits: 17,
});

function asCrystalXml(rows) {
  const escape = (value) => String(value ?? '')
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD')
    .replace(/[&<>\r]/g, (character) => xmlEntities[character]);
  const records = rows.map((row) => [
    '  <Transactions>',
    `    <date>${escape(row.date)}T00:00:00</date>`,
    `    <type>${escape(row.type)}</type>`,
    `    <category_name>${escape(row.category_name)}</category_name>`,
    `    <amount>${decimalFormat.format(row.amount)}</amount>`,
    `    <description>${escape(row.description)}</description>`,
    '  </Transactions>',
  ].join('\n'));
  return ['<?xml version="1.0" encoding="utf-8"?>', '<CashFlow>', ...records, '</CashFlow>'].join('\n');
}

function getUserId(req, db) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ') || !process.env.JWT_SECRET) return null;
  try {
    const decoded = require('jsonwebtoken').verify(header.slice(7), process.env.JWT_SECRET);
    const user = db.prepare('SELECT user_id FROM users WHERE user_id=?').get(decoded.userId);
    return user ? Number(user.user_id) : null;
  } catch { return null; }
}

function getRows(db, userId) {
  return db.prepare(`SELECT t.date,t.type,t.amount,t.description,c.name AS category_name
    FROM transactions t JOIN categories c ON t.category_id=c.category_id
    WHERE t.user_id=? ORDER BY t.date DESC,t.transaction_id DESC`).all(userId);
}

function monthly(rows) {
  const groups = new Map();
  for (const r of rows) {
    const month = String(r.date).slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) continue;
    if (!groups.has(month)) groups.set(month, { month, income: 0, expense: 0 });
    groups.get(month)[r.type] += r.amount;
  }
  return Array.from(groups.values()).sort((a, b) => a.month.localeCompare(b.month));
}

function totals(rows) {
  const income = rows.filter((r) => r.type === 'income').reduce((a, r) => a + r.amount, 0);
  const expense = rows.filter((r) => r.type === 'expense').reduce((a, r) => a + r.amount, 0);
  return { income, expense, balance: income - expense, count: rows.length };
}

async function handleGemini(res, json, summary, question) {
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
  if (!/^[a-zA-Z0-9._-]+$/.test(model)) {
    json(res, 503, { error: 'Set GEMINI_MODEL to a Gemini model ID.' });
    return;
  }

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': process.env.GEMINI_API_KEY.trim(),
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are the CashFlow budgeting assistant. Give up to three short educational budgeting tips in the language of the question. Use only the account totals provided and avoid inventing transactions or giving individualized investment advice.' }] },
        contents: [{ role: 'user', parts: [{ text: `Account totals: ${JSON.stringify(summary)}. Question: ${question.trim()}` }] }],
        generationConfig: { maxOutputTokens: 512 },
      }),
      signal: AbortSignal.timeout(16000),
    });

    if (!response.ok) {
      const error = {
        400: 'Gemini rejected the request. Check the API key and model settings.',
        401: 'Gemini did not accept the API key. Check the AI Studio project key.',
        403: 'Gemini API access is denied. Check the AI Studio project and key permissions.',
        404: 'Gemini model is unavailable. Check GEMINI_MODEL and project access.',
        429: 'Gemini quota reached. Check the API limits for this project in AI Studio.',
      }[response.status] ?? 'Gemini is temporarily unavailable.';
      json(res, 502, { error: `${error} (HTTP ${response.status})` });
      return;
    }

    const result = await response.json();
    const parts = result?.candidates?.[0]?.content?.parts ?? [];
    const answer = parts.filter((part) => !part.thought && typeof part.text === 'string')
      .map((part) => part.text).join('').trim();
    if (!answer) {
      json(res, 502, { error: 'Gemini returned no text. Try a short budgeting question.' });
      return;
    }
    json(res, 200, { answer });
  } catch (error) {
    const message = error.name === 'TimeoutError'
      ? 'Gemini timed out. Try a shorter question.'
      : 'Could not reach Gemini. Check the Ubuntu internet connection.';
    json(res, 502, { error: message });
  }
}

async function handleFeatureRoute(req, res, url, db, json) {
  const pathname = url.pathname;
  if (!pathname.startsWith('/api/feature/')) return false;
  const userId = getUserId(req, db);
  if (!userId) { json(res, 401, { error: 'Valid login required' }); return true; }

  if (req.method === 'GET' && pathname === '/api/feature/insights') {
    const rows = getRows(db, userId);
    json(res, 200, { totals: totals(rows), monthly: monthly(rows) });
    return true;
  }
  if (req.method === 'GET' && ['/api/feature/report', '/api/feature/report.csv', '/api/feature/report.xml'].includes(pathname)) {
    const month = url.searchParams.get('month');
    if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      json(res, 400, { error: 'month must be YYYY-MM' }); return true;
    }
    const rows = getRows(db, userId).filter((r) => !month || r.date.startsWith(month));
    if (pathname.endsWith('.xml')) {
      const data = asCrystalXml(rows);
      res.writeHead(200, {
        'Content-Type': 'application/xml; charset=utf-8',
        'Content-Disposition': `attachment; filename="cashflow-${month || 'all'}.xml"`,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': Buffer.byteLength(data),
      });
      res.end(data);
      return true;
    }
    if (pathname.endsWith('.csv')) {
      const data = asCsv(rows);
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="cashflow-report.csv"',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': Buffer.byteLength(data),
      });
      res.end(data);
      return true;
    }
    json(res, 200, { month: month || 'all', totals: totals(rows), transactions: rows });
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/feature/ai') {
    const useGemini = process.env.CASHFLOW_AI_PROVIDER === 'gemini';
    if (useGemini && !process.env.GEMINI_API_KEY?.trim()) {
      json(res, 503, { error: 'Gemini is not configured. Add GEMINI_API_KEY to backend/.env' });
      return true;
    }
    if (!useGemini && !process.env.OPENAI_API_KEY) {
      json(res, 503, { error: 'AI not configured. Add OPENAI_API_KEY to backend/.env' }); return true;
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 3000) { json(res, 413, { error: 'Request too large' }); return true; }
      chunks.push(chunk);
    }
    let question;
    try { question = JSON.parse(Buffer.concat(chunks).toString('utf8'))?.question; } catch { json(res, 400, { error: 'Invalid JSON' }); return true; }
    if (typeof question !== 'string' || question.trim().length < 2 || question.length > 500) {
      json(res, 400, { error: 'Question must be 2-500 characters' }); return true;
    }
    const summary = totals(getRows(db, userId));
    if (useGemini) {
      await handleGemini(res, json, summary, question);
      return true;
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      try {
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: process.env.OPENAI_MODEL || 'gpt-4.1-mini', max_completion_tokens: 480,
            messages: [
              { role: 'system', content: 'You are the CashFlow budgeting assistant. Reply in the language of the question. Give short educational budgeting suggestions. Avoid individualized investment advice and invented transactions. Financial figures are all-time aggregates for this account.' },
              { role: 'user', content: `Aggregates (in app currency): ${JSON.stringify(summary)}. Question: ${question.trim()}` },
            ],
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          json(res, 502, { error: `AI provider unavailable (${response.status})` });
          return true;
        }
        const result = await response.json();
        const answer = result?.choices?.[0]?.message?.content;
        if (typeof answer !== 'string' || !answer.trim()) {
          json(res, 502, { error: 'AI provider returned no answer' });
          return true;
        }
        json(res, 200, { answer: answer.trim() });
      } finally { clearTimeout(timeout); }
    } catch { json(res, 502, { error: 'Could not reach AI provider' }); }
    return true;
  }
  json(res, 404, { error: 'Feature route not found' });
  return true;
}

module.exports = { handleFeatureRoute, asCsv, monthly, totals };
