const { createPhoneVerification } = require('./phone_verification');
const { handleFeatureRoute } = require('./feature_routes');
require('dotenv').config();
const http = require('node:http');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const crypto = require('node:crypto');
const cloudinary = require('cloudinary').v2;
const Busboy = require('busboy');
const { buildSchema, graphql } = require('graphql');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});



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

// Standards-based GraphQL endpoint. All resolvers run with the authenticated
// request user ID, so GraphQL cannot read other users' transactions.
const graphSchema = buildSchema(`
  type Transaction { transaction_id: Int!, description: String!, amount: Float!, type: String!, date: String!, category_name: String }
  type Comment { comment_id: Int!, message: String!, username: String!, created_at: String! }
  type Feedback { likes: Int!, dislikes: Int!, myReaction: Int!, averageRating: Float!, ratingCount: Int!, myRating: Int! }
  type Query {
    transactions(limit: Int = 20): [Transaction!]!
    comments(transactionId: Int!): [Comment!]!
    feedback(transactionId: Int!): Feedback!
  }
  type Mutation {
    addComment(transactionId: Int!, message: String!): Comment!
    react(transactionId: Int!, reaction: Int!): Feedback!
    rate(transactionId: Int!, stars: Int!): Feedback!
  }
`);

function createApiServer(dbPath = DB_PATH) {
  const db = new DatabaseSync(dbPath);
  const pendingOtps = new Map();
  const verifiedEmails = new Map();
  const phoneVerification = createPhoneVerification(verifiedEmails);
  const liveSubscribers = new Map();
  function publish(transactionId, event) {
    for (const response of liveSubscribers.get(transactionId) || []) {
      response.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      user_id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL DEFAULT 'demo-only',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS verified_phones (
      user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
      phone TEXT NOT NULL UNIQUE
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
    CREATE TABLE IF NOT EXISTS transaction_attachments (
      attachment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL REFERENCES transactions(transaction_id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      cloudinary_public_id TEXT NOT NULL UNIQUE,
      secure_url TEXT NOT NULL,
      resource_type TEXT NOT NULL,
      original_filename TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS transaction_comments (
      comment_id INTEGER PRIMARY KEY AUTOINCREMENT,
      transaction_id INTEGER NOT NULL REFERENCES transactions(transaction_id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      message TEXT NOT NULL CHECK(length(message) BETWEEN 1 AND 1000),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS transaction_reactions (
      transaction_id INTEGER NOT NULL REFERENCES transactions(transaction_id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      reaction INTEGER NOT NULL CHECK(reaction IN (-1, 1)),
      PRIMARY KEY (transaction_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS transaction_ratings (
      transaction_id INTEGER NOT NULL REFERENCES transactions(transaction_id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
      stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
      PRIMARY KEY (transaction_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_comments_transaction ON transaction_comments(transaction_id);
    CREATE INDEX IF NOT EXISTS idx_attachments_transaction
      ON transaction_attachments(transaction_id, user_id);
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
    if (await phoneVerification.handle(req, res, pathname, readBody, json)) return;
    if (await handleFeatureRoute(req, res, url, db, json)) return;
    // Register API
    // Login API
    if (req.method === 'POST' && pathname === '/api/auth/login') {
      const body = await readBody(req);

      const email = typeof body.email === 'string'
        ? body.email.trim()
        : '';

      const password = typeof body.password === 'string'
        ? body.password
        : '';

      if (!email || !password) {
        return json(res, 400, { error: 'Email or username and password are required' });
      }

      const user = db.prepare(
        'SELECT user_id, username, email, password_hash FROM users WHERE username = ? OR LOWER(email) = LOWER(?)'
      ).get(email, email);

      if (!user) {
        return json(res, 401, { error: 'Invalid credentials' });
      }

      const passwordMatches = await bcrypt.compare(
        password,
        user.password_hash
      );

      if (!passwordMatches) {
        return json(res, 401, { error: 'Invalid credentials' });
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

    // Send email verification OTP
    if (req.method === 'POST' && pathname === '/api/auth/send-otp') {
      const body = await readBody(req);
      const email = typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json(res, 400, { error: 'Please enter a valid email' });
      }

      if (!process.env.EMAIL_USER || !process.env.EMAIL_APP_PASSWORD ||
          !process.env.JWT_SECRET) {
        return json(res, 503, { error: 'Email service is not configured' });
      }

      const existingEmail = db.prepare(
        'SELECT user_id FROM users WHERE email = ?'
      ).get(email);

      if (existingEmail) {
        return json(res, 409, { error: 'Email is already registered' });
      }

      const previous = pendingOtps.get(email);
      if (previous && Date.now() - previous.sentAt < 60_000) {
        return json(res, 429, { error: 'Please wait 60 seconds before requesting another OTP' });
      }

      const otp = crypto.randomInt(100000, 1000000).toString();
      const otpHash = crypto.createHash('sha256')
        .update(`${email}:${otp}:${process.env.JWT_SECRET}`)
        .digest('hex');

      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          user: process.env.EMAIL_USER,
          pass: process.env.EMAIL_APP_PASSWORD
        }
      });

      try {
        await transporter.sendMail({
          from: `"CashFlow" <${process.env.EMAIL_USER}>`,
          to: email,
          subject: 'Your CashFlow email verification code',
          text: `Your CashFlow verification code is ${otp}. It expires in 5 minutes. If you did not request this, ignore this email.`,
          html: `<p>Your CashFlow verification code is:</p><h2>${otp}</h2><p>This code expires in 5 minutes. If you did not request this, ignore this email.</p>`
        });
      } catch (error) {
        console.error('OTP email delivery failed:', error.message);
        return json(res, 502, { error: 'Could not send verification email. Check Gmail configuration.' });
      }

      pendingOtps.set(email, {
        hash: otpHash,
        expiresAt: Date.now() + 5 * 60_000,
        sentAt: Date.now(),
        attempts: 0
      });
      verifiedEmails.delete(email);

      return json(res, 200, {
        message: 'Verification code sent. Check your email.'
      });
    }

    // Verify email OTP
    if (req.method === 'POST' && pathname === '/api/auth/verify-otp') {
      const body = await readBody(req);
      const email = typeof body.email === 'string'
        ? body.email.trim().toLowerCase()
        : '';
      const otp = typeof body.otp === 'string' ? body.otp.trim() : '';

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          !/^\d{6}$/.test(otp)) {
        return json(res, 400, { error: 'Enter a valid email and 6-digit OTP' });
      }

      const record = pendingOtps.get(email);
      if (!record) {
        return json(res, 400, { error: 'No active OTP. Request a new code.' });
      }

      if (Date.now() > record.expiresAt) {
        pendingOtps.delete(email);
        return json(res, 400, { error: 'OTP expired. Request a new code.' });
      }

      if (record.attempts >= 5) {
        pendingOtps.delete(email);
        return json(res, 429, { error: 'Too many incorrect attempts. Request a new code.' });
      }

      record.attempts += 1;

      const submittedHash = crypto.createHash('sha256')
        .update(`${email}:${otp}:${process.env.JWT_SECRET}`)
        .digest('hex');

      const expected = Buffer.from(record.hash, 'hex');
      const submitted = Buffer.from(submittedHash, 'hex');

      if (!crypto.timingSafeEqual(expected, submitted)) {
        return json(res, 400, {
          error: record.attempts >= 5
            ? 'Too many incorrect attempts. Request a new code.'
            : 'Incorrect verification code'
        });
      }

      pendingOtps.delete(email);
      verifiedEmails.set(email, Date.now() + 10 * 60_000);

      return json(res, 200, {
        verified: true,
        message: 'Email verified successfully',
        phoneRequired: phoneVerification.required(),
        emailProof: phoneVerification.issueEmailProof(email)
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

      const verificationExpiry = verifiedEmails.get(email);
      if (!verificationExpiry || Date.now() > verificationExpiry) {
        verifiedEmails.delete(email);
        return json(res, 403, { error: 'Please verify your email before registering' });
      }

      const passwordHash = await bcrypt.hash(password, 12);
      // Recheck after hashing so concurrent requests cannot reuse a proof.
      if (verifiedEmails.get(email) !== verificationExpiry || Date.now() >= verificationExpiry) {
        return json(res, 403, { error: 'Please verify your email before registering' });
      }
      const phone = phoneVerification.verifiedPhone(email, body.phoneProof);
      if (phoneVerification.required() && !phone) {
        return json(res, 403, { error: 'Please verify your phone before registering' });
      }
      if (db.prepare('SELECT user_id FROM users WHERE username = ? OR email = ?').get(username, email) ||
          (phone && db.prepare('SELECT user_id FROM verified_phones WHERE phone = ?').get(phone))) {
        return json(res, 409, { error: 'Username, email or phone already exists' });
      }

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

      let newUserId;
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = db.prepare(
          'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
        ).run(username, email, passwordHash);
        newUserId = Number(result.lastInsertRowid);
        if (phone) {
          db.prepare('INSERT INTO verified_phones (user_id, phone) VALUES (?, ?)').run(newUserId, phone);
        }
        const insertDefaultCategory = db.prepare(
          'INSERT INTO categories (user_id, name, type, icon) VALUES (?, ?, ?, ?)'
        );
        for (const category of defaultCategories) insertDefaultCategory.run(newUserId, ...category);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      verifiedEmails.delete(email);
      phoneVerification.consume(email);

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

      if (pathname.startsWith('/api/categories') || pathname.startsWith('/api/transactions') || pathname === '/api/graphql') {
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

      if (pathname === '/api/graphql') {
        if (req.method !== 'POST') return json(res, 405, { error: 'POST required' });
        const body = await readBody(req);
        if (typeof body.query !== 'string' || body.query.length > 10000) {
          return json(res, 400, { error: 'A GraphQL query (max 10000 characters) is required' });
        }
        const own = (transactionId) => {
          if (!Number.isInteger(transactionId) || transactionId <= 0 ||
              !db.prepare('SELECT 1 FROM transactions WHERE transaction_id=? AND user_id=?').get(transactionId, requestUserId)) {
            throw new Error('Transaction not found');
          }
        };
        const feedback = (transactionId) => {
          const counts = db.prepare(`SELECT
            COALESCE(SUM(CASE WHEN reaction=1 THEN 1 ELSE 0 END),0) AS likes,
            COALESCE(SUM(CASE WHEN reaction=-1 THEN 1 ELSE 0 END),0) AS dislikes
            FROM transaction_reactions WHERE transaction_id=?`).get(transactionId);
          const rating = db.prepare('SELECT COALESCE(ROUND(AVG(stars),2),0) AS averageRating, COUNT(*) AS ratingCount FROM transaction_ratings WHERE transaction_id=?').get(transactionId);
          const mine = db.prepare('SELECT reaction FROM transaction_reactions WHERE transaction_id=? AND user_id=?').get(transactionId,requestUserId);
          const mineRating = db.prepare('SELECT stars FROM transaction_ratings WHERE transaction_id=? AND user_id=?').get(transactionId,requestUserId);
          return {...counts,...rating,myReaction:mine?.reaction || 0,myRating:mineRating?.stars || 0};
        };
        const commentRows = (transactionId) => db.prepare(`SELECT c.comment_id,c.message,c.created_at,u.username
          FROM transaction_comments c JOIN users u ON u.user_id=c.user_id
          WHERE c.transaction_id=? ORDER BY c.comment_id DESC LIMIT 100`).all(transactionId).reverse();
        const rootValue = {
          transactions: ({limit}) => {
            if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error('limit must be 1–100');
            return db.prepare(`SELECT t.transaction_id,t.description,t.amount,t.type,t.date,c.name AS category_name
              FROM transactions t JOIN categories c ON c.category_id=t.category_id
              WHERE t.user_id=? ORDER BY t.date DESC,t.transaction_id DESC LIMIT ?`).all(requestUserId,limit);
          },
          comments: ({transactionId}) => { own(transactionId); return commentRows(transactionId); },
          feedback: ({transactionId}) => { own(transactionId); return feedback(transactionId); },
          addComment: ({transactionId,message}) => {
            own(transactionId);
            const value=message.trim();
            if (!value || value.length>1000) throw new Error('Comment must be 1–1000 characters');
            const result=db.prepare('INSERT INTO transaction_comments(transaction_id,user_id,message) VALUES(?,?,?)').run(transactionId,requestUserId,value);
            publish(transactionId,{type:'comment',commentId:Number(result.lastInsertRowid)});
            return db.prepare(`SELECT c.comment_id,c.message,c.created_at,u.username FROM transaction_comments c JOIN users u ON u.user_id=c.user_id WHERE c.comment_id=?`).get(Number(result.lastInsertRowid));
          },
          react: ({transactionId,reaction}) => {
            own(transactionId);
            if (![0,1,-1].includes(reaction)) throw new Error('reaction must be -1, 0 or 1');
            if (reaction === 0) db.prepare('DELETE FROM transaction_reactions WHERE transaction_id=? AND user_id=?').run(transactionId,requestUserId);
            else db.prepare(`INSERT INTO transaction_reactions(transaction_id,user_id,reaction) VALUES(?,?,?)
              ON CONFLICT(transaction_id,user_id) DO UPDATE SET reaction=excluded.reaction`).run(transactionId,requestUserId,reaction);
            const data=feedback(transactionId); publish(transactionId,{type:'reaction',data});return data;
          },
          rate: ({transactionId,stars}) => {
            own(transactionId);
            if (!Number.isInteger(stars) || stars<1 || stars>5) throw new Error('stars must be 1–5');
            db.prepare(`INSERT INTO transaction_ratings(transaction_id,user_id,stars) VALUES(?,?,?)
              ON CONFLICT(transaction_id,user_id) DO UPDATE SET stars=excluded.stars`).run(transactionId,requestUserId,stars);
            const data=feedback(transactionId); publish(transactionId,{type:'rating',data});return data;
          }
        };
        const result = await graphql({ schema:graphSchema, source:body.query, rootValue,
          variableValues: body.variables && typeof body.variables === 'object' ? body.variables : {} });
        return json(res, result.errors ? 400 : 200, result);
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

      // Realtime engagement for the transaction owner. All reads/writes are user-scoped.
      const socialMatch = pathname.match(/^\/api\/transactions\/(\d+)\/(comments|reactions|rating|events)$/);
      if (socialMatch) {
        const transactionId = Number(socialMatch[1]);
        const kind = socialMatch[2];
        const owned = db.prepare('SELECT transaction_id FROM transactions WHERE transaction_id=? AND user_id=?')
          .get(transactionId, requestUserId);
        if (!owned) return json(res, 404, { error: 'transaction not found' });
        const summary = () => {
          const counts = db.prepare(`SELECT
            SUM(CASE WHEN reaction=1 THEN 1 ELSE 0 END) AS likes,
            SUM(CASE WHEN reaction=-1 THEN 1 ELSE 0 END) AS dislikes
            FROM transaction_reactions WHERE transaction_id=?`).get(transactionId);
          const mine = db.prepare('SELECT reaction FROM transaction_reactions WHERE transaction_id=? AND user_id=?')
            .get(transactionId, requestUserId);
          const rating = db.prepare('SELECT ROUND(AVG(stars),2) AS average,COUNT(*) AS count FROM transaction_ratings WHERE transaction_id=?')
            .get(transactionId);
          const myRating = db.prepare('SELECT stars FROM transaction_ratings WHERE transaction_id=? AND user_id=?')
            .get(transactionId, requestUserId);
          return {likes: counts.likes || 0, dislikes: counts.dislikes || 0,
            myReaction: mine?.reaction || 0, averageRating: rating.average || 0,
            ratingCount: rating.count, myRating: myRating?.stars || 0};
        };
        if (kind === 'events' && req.method === 'GET') {
          res.writeHead(200, {'Content-Type':'text/event-stream','Cache-Control':'no-cache',
            'Connection':'keep-alive','Access-Control-Allow-Origin':'*'});
          res.write(': connected\n\n');
          if (!liveSubscribers.has(transactionId)) liveSubscribers.set(transactionId, new Set());
          const clients = liveSubscribers.get(transactionId);
          clients.add(res);
          const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 20000);
          req.on('close', () => { clearInterval(heartbeat); clients.delete(res); if (!clients.size) liveSubscribers.delete(transactionId); });
          return;
        }
        if (kind === 'comments') {
          if (req.method === 'GET') {
            const rows = db.prepare(`SELECT c.comment_id,c.message,c.created_at,u.username
              FROM transaction_comments c JOIN users u ON u.user_id=c.user_id
              WHERE c.transaction_id=? ORDER BY c.comment_id DESC LIMIT 100`).all(transactionId);
            return json(res, 200, {data: rows.reverse()});
          }
          if (req.method === 'POST') {
            const body = await readBody(req);
            const message = typeof body.message === 'string' ? body.message.trim() : '';
            if (!message || message.length > 1000) return json(res,400,{error:'Comment must be 1–1000 characters'});
            const result = db.prepare('INSERT INTO transaction_comments(transaction_id,user_id,message) VALUES(?,?,?)')
              .run(transactionId,requestUserId,message);
            publish(transactionId,{type:'comment',commentId:Number(result.lastInsertRowid)});
            return json(res,201,{data:{comment_id:Number(result.lastInsertRowid),message}});
          }
        }
        if (kind === 'reactions') {
          if (req.method === 'GET') return json(res,200,{data:summary()});
          if (req.method === 'PUT') {
            const body = await readBody(req);
            if (![0,1,-1].includes(body.reaction)) return json(res,400,{error:'reaction must be -1, 0 or 1'});
            if (body.reaction === 0) db.prepare('DELETE FROM transaction_reactions WHERE transaction_id=? AND user_id=?').run(transactionId,requestUserId);
            else db.prepare(`INSERT INTO transaction_reactions(transaction_id,user_id,reaction) VALUES(?,?,?)
              ON CONFLICT(transaction_id,user_id) DO UPDATE SET reaction=excluded.reaction`)
              .run(transactionId,requestUserId,body.reaction);
            const data=summary(); publish(transactionId,{type:'reaction',data});
            return json(res,200,{data});
          }
        }
        if (kind === 'rating') {
          if (req.method === 'GET') return json(res,200,{data:summary()});
          if (req.method === 'PUT') {
            const body = await readBody(req);
            if (!Number.isInteger(body.stars) || body.stars<1 || body.stars>5)
              return json(res,400,{error:'stars must be an integer from 1 to 5'});
            db.prepare(`INSERT INTO transaction_ratings(transaction_id,user_id,stars) VALUES(?,?,?)
              ON CONFLICT(transaction_id,user_id) DO UPDATE SET stars=excluded.stars`)
              .run(transactionId,requestUserId,body.stars);
            const data=summary(); publish(transactionId,{type:'rating',data});
            return json(res,200,{data});
          }
        }
        return json(res,405,{error:'Method not allowed'});
      }

      const attachmentMatch = pathname.match(/^\/api\/transactions\/(\d+)\/attachments(?:\/(\d+))?$/);

      if (attachmentMatch) {
        const transactionId = Number(attachmentMatch[1]);
        const attachmentId = attachmentMatch[2] ? Number(attachmentMatch[2]) : null;

        const transaction = db.prepare(
          'SELECT transaction_id FROM transactions WHERE transaction_id=? AND user_id=?'
        ).get(transactionId, requestUserId);

        if (!transaction) return json(res, 404, { error: 'transaction not found' });

        // List attachments
        if (req.method === 'GET' && attachmentId === null) {
          const rows = db.prepare(`
            SELECT attachment_id, transaction_id, original_filename,
                   mime_type, file_size, secure_url, created_at
            FROM transaction_attachments
            WHERE transaction_id=? AND user_id=?
            ORDER BY created_at DESC, attachment_id DESC
          `).all(transactionId, requestUserId);

          return json(res, 200, { data: rows });
        }

        // Upload attachment
        if (req.method === 'POST' && attachmentId === null) {
          if (!(req.headers['content-type'] || '').toLowerCase().startsWith('multipart/form-data;')) {
            return json(res, 400, { error: 'Content-Type must be multipart/form-data' });
          }

          if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
            return json(res, 503, { error: 'Cloudinary not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET in backend/.env, then restart the backend.' });
          }
          let uploaded;

          try {
            uploaded = await receiveAttachment(req, transactionId);
          } catch (error) {
            const message = error?.message || 'File upload failed';
            const status = message.includes('5 MB') ? 413
              : message.includes('Cloudinary') || message.includes('upload failed') ? 502
              : 400;

            return json(res, status, { error: message });
          }

          try {
            const result = db.prepare(`
              INSERT INTO transaction_attachments
                (transaction_id, user_id, cloudinary_public_id, secure_url,
                 resource_type, original_filename, mime_type, file_size)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              transactionId, requestUserId, uploaded.publicId,
              uploaded.secureUrl, uploaded.resourceType,
              uploaded.filename, uploaded.mimeType, uploaded.fileSize
            );

            const saved = db.prepare(`
              SELECT attachment_id, transaction_id, original_filename,
                     mime_type, file_size, secure_url, created_at
              FROM transaction_attachments
              WHERE attachment_id=? AND user_id=?
            `).get(Number(result.lastInsertRowid), requestUserId);

            return json(res, 201, { data: saved });
          } catch (error) {
            try {
              await cloudinary.uploader.destroy(uploaded.publicId, {
                resource_type: uploaded.resourceType,
              });
            } catch (cleanupError) {
              console.error('Cloudinary cleanup failed:', cleanupError.message);
            }
            throw error;
          }
        }

        // Delete attachment
        if (req.method === 'DELETE' && attachmentId !== null) {
          const attachment = db.prepare(`
            SELECT attachment_id, cloudinary_public_id, resource_type
            FROM transaction_attachments
            WHERE attachment_id=? AND transaction_id=? AND user_id=?
          `).get(attachmentId, transactionId, requestUserId);

          if (!attachment) {
            return json(res, 404, { error: 'attachment not found' });
          }

          const deletion = await cloudinary.uploader.destroy(
            attachment.cloudinary_public_id,
            { resource_type: attachment.resource_type }
          );

          if (deletion.result !== 'ok' && deletion.result !== 'not_found') {
            return json(res, 502, {
              error: 'Cloudinary could not delete the attachment'
            });
          }

          db.prepare(`
            DELETE FROM transaction_attachments
            WHERE attachment_id=? AND transaction_id=? AND user_id=?
          `).run(attachmentId, transactionId, requestUserId);

          return json(res, 200, {
            message: 'Attachment deleted',
            attachment_id: attachmentId
          });
        }

        return json(res, 405, { error: 'Method not allowed for attachment route' });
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

  // Test-only helper: simulate successful email verification without sending email.
  if (process.env.CASHFLOW_TEST_MODE === '1') {
    server.markEmailVerifiedForTest = (email) => {
      const normalized = email.trim().toLowerCase();
      verifiedEmails.set(normalized, Date.now() + 10 * 60 * 1000);
      return phoneVerification.issueEmailProof(normalized);
    };
  }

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


const MAX_ATTACHMENT_SIZE = 5 * 1024 * 1024;

const ALLOWED_ATTACHMENT_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);


function receiveAttachment(req, transactionId) {
  return new Promise((resolve, reject) => {
    let busboy;
    let uploadPromise = null;
    let uploadError = null;
    let fileSeen = false;
    let originalFilename = '';
    let mimeType = '';

    try {
      busboy = Busboy({
        headers: req.headers,
        limits: { files: 1, fileSize: MAX_ATTACHMENT_SIZE },
      });
    } catch (_) {
      return reject(new Error('Invalid multipart request'));
    }

    busboy.on('file', (fieldName, file, info) => {
      if (fieldName !== 'file' || fileSeen) {
        uploadError = new Error('Upload exactly one file using the file field');
        file.resume();
        return;
      }

      fileSeen = true;
      originalFilename = path.basename((info.filename || 'attachment').replace(/\\/g, '/'));
      mimeType = (info.mimeType || '').toLowerCase();

      if (!ALLOWED_ATTACHMENT_TYPES.has(mimeType)) {
        uploadError = new Error('Only JPEG, PNG, WEBP and PDF files are allowed');
        file.resume();
        return;
      }

      const resourceType = mimeType === 'application/pdf' ? 'raw' : 'image';

      let uploadResolve;
      let uploadReject;

      uploadPromise = new Promise((res, rej) => {
        uploadResolve = res;
        uploadReject = rej;
      });

      uploadPromise.catch((error) => { uploadError = error; });

      const uploadStream = cloudinary.uploader.upload_stream({
        folder: `cashflow/transactions/${transactionId}`,
        resource_type: resourceType,
      }, (error, result) => {
        if (error) return uploadReject(error);
        uploadResolve(result);
      });

      file.on('limit', () => {
        const error = new Error('File exceeds the 5 MB upload limit');
        uploadError = error;
        uploadReject(error);
        uploadStream.destroy();
      });

      file.on('error', (error) => {
        uploadError = error;
        uploadReject(error);
        uploadStream.destroy();
      });

      file.pipe(uploadStream);
    });

    busboy.on('filesLimit', () => {
      uploadError = new Error('Only one file can be uploaded at a time');
    });

    busboy.on('error', reject);

    busboy.on('finish', async () => {
      if (uploadError) return reject(uploadError);
      if (!fileSeen) return reject(new Error('No file was uploaded'));
      if (!uploadPromise) return reject(new Error('File upload was not started'));

      try {
        const result = await uploadPromise;

        resolve({
          publicId: result.public_id,
          secureUrl: result.secure_url,
          resourceType: result.resource_type,
          filename: originalFilename,
          mimeType,
          fileSize: result.bytes,
        });
      } catch (error) {
        reject(error);
      }
    });

    req.pipe(busboy);
  });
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
