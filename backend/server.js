require('dotenv').config();
const http = require('node:http');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const PORT = Number(process.env.PORT || 3000);
const DB_PATH = process.env.CASHFLOW_DB || path.join(__dirname, 'cashflow.sqlite');
const VALID_TYPES = ['income', 'expense'];

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(body);
}

function createApiServer(dbPath = DB_PATH) {
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT 'demo-only',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS categories (
      category_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income','expense')),
      icon TEXT NOT NULL DEFAULT 'category'
    );
    CREATE TABLE IF NOT EXISTS transactions (
      transaction_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(category_id),
      type TEXT NOT NULL CHECK(type IN ('income','expense')),
      amount REAL NOT NULL CHECK(amount > 0),
      description TEXT NOT NULL DEFAULT '',
      date TEXT NOT NULL,
      time TEXT NOT NULL DEFAULT '12:00'
    );
    CREATE TABLE IF NOT EXISTS budgets (
      budget_id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      category_id INTEGER NOT NULL REFERENCES categories(category_id),
      limit_amount REAL NOT NULL CHECK(limit_amount > 0),
      month TEXT NOT NULL
    );
  `);

  let demo = db.prepare('SELECT user_id FROM users WHERE username=?').get('demo');
  if (!demo) {
    const result = db.prepare('INSERT INTO users(username,email,password_hash) VALUES(?,?,?)')
      .run('demo', 'demo@cashflow.local', 'demo-only-not-a-real-password');
    demo = { user_id: Number(result.lastInsertRowid) };
  }
  const userId = Number(demo.user_id);
  const categorySeed = [
    [1, 'Salary', 'income', 'payments'], [2, 'Freelance', 'income', 'work'],
    [3, 'Food', 'expense', 'restaurant'], [4, 'Transport', 'expense', 'directions_bus'],
    [5, 'Bills', 'expense', 'receipt'], [6, 'Shopping', 'expense', 'shopping_bag'],
    [7, 'Health', 'expense', 'medical_services'], [8, 'Education', 'expense', 'school'],
  ];
  const insertCategory = db.prepare('INSERT OR IGNORE INTO categories(category_id,user_id,name,type,icon) VALUES(?,?,?,?,?)');
  const categoryExists = db.prepare('SELECT category_id FROM categories WHERE category_id=?');
  for (const [id, name, type, icon] of categorySeed) {
    if (!categoryExists.get(id)) insertCategory.run(id, userId, name, type, icon);
  }
  const transactionCount = db.prepare('SELECT COUNT(*) AS count FROM transactions WHERE user_id=?').get(userId).count;
  if (transactionCount === 0) {
    const samples = [
      ['Lunch at campus',3,'expense',180], ['Bus fare',4,'expense',40], ['Monthly salary',1,'income',28000],
      ['Groceries',3,'expense',650], ['Internet bill',5,'expense',800], ['Notebook and pens',8,'expense',220],
      ['Freelance logo design',2,'income',3500], ['Medicine',7,'expense',320], ['New shirt',6,'expense',950],
      ['Rickshaw fare',4,'expense',90], ['Dinner',3,'expense',260], ['Electricity bill',5,'expense',1250],
      ['Course materials',8,'expense',500], ['Project payment',2,'income',1800], ['Breakfast',3,'expense',100],
      ['Doctor visit',7,'expense',600], ['Household shopping',6,'expense',1400], ['Bus pass',4,'expense',500],
      ['Monthly salary',1,'income',28000], ['Coffee',3,'expense',120], ['Water bill',5,'expense',350],
      ['Freelance writing',2,'income',2200], ['Lunch',3,'expense',200], ['USB drive',6,'expense',700],
      ['Exam guide',8,'expense',450], ['Pharmacy',7,'expense',230], ['Transport',4,'expense',70],
      ['Dinner with friends',3,'expense',480], ['Phone recharge',5,'expense',300], ['Freelance task',2,'income',1200],
    ];
    const insert = db.prepare('INSERT INTO transactions(user_id,category_id,type,amount,description,date,time) VALUES(?,?,?,?,?,?,?)');
    const now = new Date();
    samples.forEach((item, index) => {
      const date = new Date(now);
      date.setDate(now.getDate() - index);
      insert.run(userId, item[1], item[2], item[3], item[0], date.toISOString().slice(0, 10), '12:00');
    });
  }

  async function handler(req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      return res.end();
    }
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    try {
    // Register API
    // Login API
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);

      const email = typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';

      const password = typeof body.password === 'string'
        ? body.password
        : '';

      if (!email || !password) {
        return json(res, 400, { error: 'Email and password are required' });
      }

      const user = db.prepare(
        'SELECT user_id, username, email, password_hash FROM users WHERE email = ?'
      ).get(email);

      if (!user) {
        return json(res, 401, { error: 'Invalid email or password' });
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.password_hash
      );

      if (!passwordMatches) {
        return json(res, 401, { error: 'Invalid email or password' });
      }

      const token = jwt.sign(
        {
          userId: user.user_id,
          username: user.username
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
      );

      return json(res, 200, {
        message: 'Login successful',
        token,
        user: {
          user_id: user.user_id,
          username: user.username,
          email: user.email
        }
      });
    }
    if (req.method === 'GET' && pathname === '/api/auth/check-username') {
      const username = typeof url.searchParams.get('username') === 'string'
        ? url.searchParams.get('username').trim()
        : '';

      if (username.length < 3) {
        return json(res, 400, { available: false, error: 'Username must be at least 3 characters' });
      }

      const existingUser = db.prepare(
        'SELECT user_id FROM users WHERE username = ?'
      ).get(username);

      return json(res, 200, {
        available: !existingUser,
        message: existingUser ? 'Username already taken' : 'Username available'
      });
    }

    if (req.method === 'POST' && pathname === '/api/auth/register') {
      const body = await readBody(req);

      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body.password === 'string' ? body.password : '';

      if (username.length < 3) {
        return json(res, 400, { error: 'Username must be at least 3 characters' });
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json(res, 400, { error: 'Please enter a valid email' });
      }

      if (password.length < 6) {
        return json(res, 400, { error: 'Password must be at least 6 characters' });
      }

      const existingUser = db.prepare(
        'SELECT user_id FROM users WHERE username = ? OR email = ?'
      ).get(username, email);

      if (existingUser) {
        return json(res, 409, { error: 'Username or email already exists' });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const result = db.prepare(
        'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
      ).run(username, email, passwordHash);

      const newUserId = Number(result.lastInsertRowid);

      const defaultCategories = [
        ['Salary', 'income', 'payments'],
        ['Freelance', 'income', 'work'],
        ['Food', 'expense', 'restaurant'],
        ['Transport', 'expense', 'directions_bus'],
        ['Bills', 'expense', 'receipt'],
        ['Shopping', 'expense', 'shopping_bag'],
        ['Health', 'expense', 'medical_services'],
        ['Education', 'expense', 'school']
      ];

      const insertDefaultCategory = db.prepare(
        'INSERT INTO categories (user_id, name, type, icon) VALUES (?, ?, ?, ?)'
      );

      for (const category of defaultCategories) {
        insertDefaultCategory.run(newUserId, ...category);
      }

      return json(res, 201, {
        message: 'Registration successful',
        user: {
          user_id: newUserId,
          username,
          email
        }
      });
    }
      // Verify JWT Token
      if (req.method === 'GET' && pathname === '/api/auth/me') {
        const authHeader = req.headers.authorization || '';

        if (!authHeader.startsWith('Bearer ')) {
          return json(res, 401, { error: 'Authentication token required' });
        }

        try {
          const decoded = jwt.verify(
            authHeader.slice(7),
            process.env.JWT_SECRET
          );

          const user = db.prepare(
            'SELECT user_id, username, email FROM users WHERE user_id = ?'
          ).get(decoded.userId);

          if (!user) {
            return json(res, 401, { error: 'User not found' });
          }

          return json(res, 200, { authenticated: true, user });
        } catch (error) {
          return json(res, 401, { error: 'Invalid or expired token' });
        }
      }

      if (req.method === 'GET' && pathname === '/api/health') {
        return json(res, 200, { status: 'ok', service: 'CashFlow API' });
      }
      // Authenticate users accessing categories and transactions
      let requestUserId = userId;

      if (pathname.startsWith('/api/categories') || pathname.startsWith('/api/transactions')) {
        const authHeader = req.headers.authorization || '';

        if (!authHeader.startsWith('Bearer ')) {
          return json(res, 401, { error: 'Authentication required' });
        }

        try {
          const decoded = jwt.verify(authHeader.slice(7), process.env.JWT_SECRET);
          const authenticatedUser = db.prepare(
            'SELECT user_id FROM users WHERE user_id = ?'
          ).get(decoded.userId);

          if (!authenticatedUser) {
            return json(res, 401, { error: 'User not found' });
          }

          requestUserId = Number(authenticatedUser.user_id);
        } catch (error) {
          return json(res, 401, { error: 'Invalid or expired token' });
        }
      }

      if (req.method === 'GET' && pathname === '/api/categories') {
        const type = url.searchParams.get('type');
        if (type && !VALID_TYPES.includes(type)) return json(res, 400, { error: 'type must be income or expense' });
        const rows = type
          ? db.prepare('SELECT category_id, name AS category_name, type, icon FROM categories WHERE user_id=? AND type=? ORDER BY name').all(requestUserId, type)
          : db.prepare('SELECT category_id, name AS category_name, type, icon FROM categories WHERE user_id=? ORDER BY name').all(requestUserId);
        return json(res, 200, { data: rows });
      }
      if (req.method === 'GET' && pathname === '/api/transactions') {
        const pageValue = url.searchParams.get('page');
        const limitValue = url.searchParams.get('limit');
        const page = parsePositiveInteger(pageValue, 'page');
        const limit = parsePositiveInteger(limitValue, 'limit', 10, 100);
        if (page.error) return json(res, 400, { error: page.error });
        if (limit.error) return json(res, 400, { error: limit.error });

        const type = url.searchParams.get('type');
        const categoryId = url.searchParams.get('category_id');
        if (type && !VALID_TYPES.includes(type)) return json(res, 400, { error: 'type must be income or expense' });
        if (categoryId !== null && categoryId !== '' && !/^\d+$/.test(categoryId)) return json(res, 400, { error: 'category_id must be a positive integer' });

        const where = ['t.user_id=?'];
        const args = [requestUserId];
        if (type) {
          where.push('t.type=?');
          args.push(type);
        }
        if (categoryId !== null && categoryId !== '') {
          const parsedCategoryId = Number(categoryId);
          if (parsedCategoryId <= 0) return json(res, 400, { error: 'category_id must be a positive integer' });
          where.push('t.category_id=?');
          args.push(parsedCategoryId);
        }
        const whereSql = `WHERE ${where.join(' AND ')}`;
        const total = db.prepare(`SELECT COUNT(*) AS total FROM transactions t ${whereSql}`).get(...args).total;
        const rows = db.prepare(`SELECT t.transaction_id,t.user_id,t.category_id,c.name AS category_name,t.type,t.amount,t.description,t.date,t.time
          FROM transactions t JOIN categories c ON c.category_id=t.category_id ${whereSql}
          ORDER BY t.date DESC,t.transaction_id DESC LIMIT ? OFFSET ?`).all(...args, limit.value, (page.value - 1) * limit.value);
        return json(res, 200, { data: rows, page: page.value, limit: limit.value, total, totalPages: Math.max(1, Math.ceil(total / limit.value)) });
      }
      if (req.method === 'POST' && pathname === '/api/transactions') {
        const body = await readBody(req);
        const normalized = normalizeTransactionPayload(body, db, requestUserId);
        if (normalized.error) return json(res, 400, { error: normalized.error });
        const result = db.prepare('INSERT INTO transactions(user_id,category_id,type,amount,description,date,time) VALUES(?,?,?,?,?,?,?)')
          .run(requestUserId, Number(normalized.category_id), normalized.type, normalized.amount, normalized.description, normalized.date, normalized.time);
        return json(res, 201, { data: getTransaction(db, Number(result.lastInsertRowid)) });
      }
      const match = pathname.match(/^\/api\/transactions\/(\d+)$/);
      if (match && req.method === 'PUT') {
        const id = Number(match[1]);
        const current = db.prepare('SELECT * FROM transactions WHERE transaction_id=? AND user_id=?').get(id, requestUserId);
        if (!current) return json(res, 404, { error: 'transaction not found' });
        const body = await readBody(req);
        const merged = {
          ...current,
          ...body,
          type: body.type ?? current.type,
          amount: body.amount ?? current.amount,
          description: body.description ?? current.description,
          date: body.date ?? current.date,
          time: body.time ?? current.time,
          category_id: body.category_id ?? current.category_id,
        };
        const normalized = normalizeTransactionPayload(merged, db, requestUserId);
        if (normalized.error) return json(res, 400, { error: normalized.error });
        db.prepare('UPDATE transactions SET category_id=?,type=?,amount=?,description=?,date=?,time=? WHERE transaction_id=? AND user_id=?')
          .run(Number(normalized.category_id), normalized.type, normalized.amount, normalized.description, normalized.date, normalized.time, id, requestUserId);
        return json(res, 200, { data: getTransaction(db, id) });
      }
      if (match && req.method === 'DELETE') {
        const id = Number(match[1]);
        const result = db.prepare('DELETE FROM transactions WHERE transaction_id=? AND user_id=?').run(id, requestUserId);
        if (!result.changes) return json(res, 404, { error: 'transaction not found' });
        return json(res, 200, { message: 'Transaction deleted', transaction_id: id });
      }
      return json(res, 404, { error: 'Route not found' });
    } catch (error) {
      if (error && error.message === 'Invalid JSON body') return json(res, 400, { error: error.message });
      if (error && error.message === 'Request body too large') return json(res, 413, { error: error.message });
      console.error(error);
      return json(res, 500, { error: 'Internal server error' });
    }
  }

  const server = http.createServer((req, res) => { handler(req, res); });
  server.database = db;
  return server;
}

function getTransaction(db, id) {
  return db.prepare(`SELECT t.transaction_id,t.user_id,t.category_id,c.name AS category_name,t.type,t.amount,t.description,t.date,t.time
    FROM transactions t JOIN categories c ON c.category_id=t.category_id WHERE t.transaction_id=?`).get(id);
}

function normalizeTransactionPayload(body, db, requestUserId) {
  if (!body || typeof body !== 'object') return { error: 'request body is required' };

  const rawType = typeof body.type === 'string' ? body.type.trim().toLowerCase() : body.type;
  if (!VALID_TYPES.includes(rawType)) return { error: 'type must be income or expense' };

  const numericAmount = Number(body.amount);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return { error: 'amount must be a positive number' };

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (!description) return { error: 'description is required' };

  const date = typeof body.date === 'string' ? body.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00`))) return { error: 'date must use YYYY-MM-DD' };

  const categoryId = Number(body.category_id);
  if (!Number.isInteger(categoryId) || categoryId <= 0) return { error: 'category_id is required' };

  const category = db.prepare('SELECT category_id,type FROM categories WHERE category_id=? AND user_id=?').get(categoryId, requestUserId);
  if (!category) return { error: 'category does not exist' };
  if (category.type !== rawType) return { error: 'category type must match transaction type' };

  const timeRaw = typeof body.time === 'string' ? body.time.trim() : '12:00';
  const time = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(timeRaw) ? timeRaw.slice(0, 5) : '12:00';

  return {
    type: rawType,
    amount: numericAmount,
    description,
    date,
    category_id: categoryId,
    time,
  };
}

function parsePositiveInteger(value, name, defaultValue = 1, maxValue = Number.MAX_SAFE_INTEGER) {
  const raw = value ?? `${defaultValue}`;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maxValue) {
    return { error: `${name} must be a positive integer between 1 and ${maxValue}` };
  }
  return { value: parsed };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 100 * 1024) {
        reject(new Error('Request body too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (_) { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

if (require.main === module) {
  const server = createApiServer();
  server.listen(PORT, '0.0.0.0', () => console.log(`CashFlow API listening at http://localhost:${PORT}`));
}

module.exports = { createApiServer };
