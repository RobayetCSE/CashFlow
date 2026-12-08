const { spawn, spawnSync } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { mkdtempSync, rmSync } = require('node:fs');
const { once } = require('node:events');
const { tmpdir } = require('node:os');
const path = require('node:path');

async function main() {
  const apiOnly = process.argv.includes('--api-only');
  if (Number(process.versions.node.split('.')[0]) < 24) {
    throw new Error('Install Node.js 24 to run the CashFlow demo.');
  }

  const backend = path.join(__dirname, 'backend');
  const install = spawnSync('npm', ['ci', '--omit=dev'], {
    cwd: backend,
    stdio: 'inherit',
  });
  if (install.status !== 0) {
    throw install.error ?? new Error('CashFlow backend dependency installation failed.');
  }

  const profile = mkdtempSync(path.join(tmpdir(), 'cashflow-demo-'));
  let server;
  let app;
  const stop = () => {
    if (app) app.kill('SIGINT');
    else if (server?.listening) {
      server.close();
      server.closeAllConnections();
    }
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  try {
    // Use an isolated profile and in-memory database for synthetic demo data.
    process.chdir(profile);
    process.env.JWT_SECRET = randomBytes(32).toString('hex');
    delete process.env.CASHFLOW_TEST_MODE;
    const { createApiServer } = require('./backend/server');
    const bcrypt = require('./backend/node_modules/bcryptjs');
    server = createApiServer(':memory:');

    const password = randomBytes(9).toString('base64url');
    const db = server.database;
    const { user_id: demoUser } = db.prepare('SELECT user_id FROM users WHERE username=?').get('demo');
    db.prepare('UPDATE users SET password_hash=? WHERE user_id=?').run(bcrypt.hashSync(password, 12), demoUser);
    const category = db.prepare('SELECT category_id FROM categories WHERE user_id=? AND name=?').get(demoUser, 'Food');
    const insert = db.prepare(`
      INSERT INTO transactions (user_id, category_id, type, amount, description, date)
      VALUES (?, ?, 'expense', ?, 'Monthly demo expense', ?)
    `);
    const now = new Date();
    for (const offset of [4, 3, 2]) {
      const date = new Date(Date.UTC(now.getFullYear(), now.getMonth() - offset, 10));
      insert.run(demoUser, category.category_id, (5 - offset) * 100, date.toISOString().slice(0, 10));
    }

    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const url = `http://127.0.0.1:${server.address().port}/api`;
    console.log(`CashFlow demo API ${url}\nUsername: demo\nTemporary password: ${password}`);
    if (apiOnly) {
      await once(server, 'close');
      return;
    }

    app = spawn('flutter', ['run', '-d', 'linux', `--dart-define=API_BASE_URL=${url}`], {
      cwd: __dirname,
      env: { ...process.env, XDG_CONFIG_HOME: profile, XDG_DATA_HOME: profile },
      stdio: 'inherit',
    });
    const [code] = await once(app, 'exit');
    process.exitCode = code ?? 0;
  } finally {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    if (server?.listening) {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    }
    server?.database.close();
    process.chdir(__dirname);
    rmSync(profile, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
