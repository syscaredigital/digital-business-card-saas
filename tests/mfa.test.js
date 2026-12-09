const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const express = require('../backend/node_modules/express');
const { Pool } = require('../backend/node_modules/pg');
const bcrypt = require('../backend/node_modules/bcrypt');
const jwt = require('../backend/node_modules/jsonwebtoken');
const pool = require('../backend/config/database.config');
const mfa = require('../backend/services/mfa.service');

test('TOTP follows RFC 6238 SHA-1 vectors, checks time windows and rejects replay', () => {
  const secret = mfa.base32(Buffer.from('12345678901234567890'));
  for (const [time, expected] of [[59,'287082'],[1111111109,'081804'],[1111111111,'050471'],[1234567890,'005924'],[2000000000,'279037'],[20000000000,'353130']]) {
    assert.equal(mfa.otp(secret, Math.floor(time / 30)), expected);
  }
  assert.equal(mfa.verifyOtp(secret, '287082', -1, 59000), 1);
  assert.equal(mfa.verifyOtp(secret, '287082', 1, 59000), null);
  assert.equal(mfa.verifyOtp(secret, '287082', -1, 150000), null);
  assert.equal(mfa.verifyOtp(secret, '28708x', -1, 59000), null);
});

test('MFA login lifecycle against isolated PostgreSQL tables', async t => {
  assert.ok(['localhost','127.0.0.1','::1'].includes(pool.options.host));
  assert.notEqual(process.env.NODE_ENV, 'production');
  const schema = 'mfa_test_' + crypto.randomBytes(8).toString('hex');
  const originalQuery = pool.query.bind(pool), originalConnect = pool.connect.bind(pool);
  const db = new Pool({ ...pool.options, password: pool.options.password, options: `-c search_path=${schema}`, max: 6 });
  const oldKey = process.env.MFA_ENCRYPTION_KEY;
  process.env.MFA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('hex');
  const password = 'MFA test password 123!';
  let server;
  try {
    await originalQuery(`CREATE SCHEMA "${schema}"`);
    await db.query(`CREATE TABLE roles(id INTEGER PRIMARY KEY,name TEXT);
      CREATE TABLE companies(id INTEGER PRIMARY KEY,name TEXT,status TEXT);
      CREATE TABLE users(id INTEGER PRIMARY KEY,role_id INTEGER,company_id INTEGER,name TEXT,email TEXT,password TEXT,
        phone TEXT,status TEXT,preferred_currency TEXT,auth_version INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW(),updated_at TIMESTAMPTZ DEFAULT NOW(),last_login TIMESTAMPTZ);
      INSERT INTO roles VALUES(1,'super_admin'),(2,'company_admin'),(3,'user');`);
    for (const file of ['033_create_auth_sessions_table.sql','065_create_rate_limit_buckets.sql','088_add_mfa.sql']) {
      await db.query(fs.readFileSync(path.join(__dirname, '../database/migrations', file), 'utf8'));
    }
    const passwordHash = await bcrypt.hash(password, 4);
    for (let id = 1; id <= 3; id++) await db.query("INSERT INTO users(id,role_id,name,email,password,status) VALUES($1,$1,'MFA User',$2,$3,'active')", [id, `mfa${id}@example.test`, passwordHash]);
    pool.query = db.query.bind(db); pool.connect = db.connect.bind(db);
    const app = express(); app.use(express.json());
    app.use('/api/auth', require('../backend/routes/auth.routes'));
    app.get('/protected', require('../backend/middlewares/auth.middleware'), (req, res) => res.json({ id: req.user.id }));
    app.use(express.static(path.join(__dirname, '../frontend')));
    app.use((error, req, res, next) => res.status(error.status || 500).json({ message: error.message }));
    server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    const origin = `http://127.0.0.1:${server.address().port}`;
    async function post(route, body, headers = {}) {
      const response = await fetch(origin + '/api/auth/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
      return { status: response.status, body: await response.json(), headers: response.headers };
    }
    const login = (id = 1) => post('login', { email: `mfa${id}@example.test`, password });
    const verify = (challenge, code, headers) => post('mfa/verify', { challengeToken: challenge.body.challengeToken, code }, headers);
    const protectedStatus = async token => {
      const response = await fetch(origin + '/protected', { headers: { Authorization: `Bearer ${token}` } });
      await response.text(); return response.status;
    };
    let challenge, secret, enrolled, codes;
    await t.test('all three roles require enrollment without issuing a session', async () => {
      for (let id = 1; id <= 3; id++) {
        const result = await login(id);
        assert.equal(result.status, 200);
        assert.equal(result.body.mfaRequired, true);
        assert.equal(result.body.token, undefined);
        assert.equal(result.headers.get('set-cookie'), null);
        assert.match(result.body.setup.secret, /^[A-Z2-7]{32}$/);
        assert.match(result.body.setup.qrCode, /^data:image\/png;base64,/);
      }
      assert.equal(Number((await db.query('SELECT COUNT(*) FROM auth_sessions')).rows[0].count), 0);
      challenge = await login(); secret = challenge.body.setup.secret;
      const stored = (await db.query('SELECT * FROM mfa_challenges WHERE user_id=1')).rows[0];
      assert.notEqual(stored.token_hash, challenge.body.challengeToken);
      assert.ok(!stored.pending_secret.includes(secret));
      assert.equal(mfa.decrypt(stored.pending_secret), secret);
      assert.equal(await protectedStatus(challenge.body.challengeToken), 401);
    });
    await t.test('wrong codes do not enable MFA; valid setup returns ten recovery codes and a session', async () => {
      assert.equal((await verify(challenge, 'wrong')).status, 401);
      assert.equal((await db.query('SELECT enabled_at FROM user_mfa WHERE user_id=1')).rows[0].enabled_at, null);
      enrolled = await verify(challenge, mfa.otp(secret, Math.floor(Date.now() / 30000)));
      assert.equal(enrolled.status, 200, JSON.stringify(enrolled.body));
      codes = enrolled.body.recoveryCodes;
      assert.equal(codes.length, 10);
      assert.equal(jwt.decode(enrolled.body.token).mfa, true);
      assert.equal(await protectedStatus(enrolled.body.token), 200);
      assert.equal((await verify(challenge, codes[0])).status, 401);
      const state = (await db.query('SELECT * FROM user_mfa WHERE user_id=1')).rows[0];
      assert.ok(state.enabled_at);
      assert.ok(!state.recovery_hashes.includes(codes[0]));
    });
    await t.test('existing enrollment is never exposed; reused TOTP is rejected', async () => {
      challenge = await login();
      assert.equal(challenge.body.setup, undefined);
      const counter = (await db.query('SELECT last_counter FROM user_mfa WHERE user_id=1')).rows[0].last_counter;
      assert.equal((await verify(challenge, mfa.otp(secret, counter))).status, 401);
    });
    await t.test('concurrent recovery attempts succeed once and cookie sessions work', async () => {
      const results = await Promise.all([verify(challenge, codes[0], { 'X-Session-Mode': 'cookie' }), verify(challenge, codes[0], { 'X-Session-Mode': 'cookie' })]);
      assert.deepEqual(results.map(result => result.status).sort(), [200, 401]);
      const success = results.find(result => result.status === 200);
      assert.equal(success.body.token, undefined);
      assert.equal(success.body.authenticated, true);
      assert.match(success.headers.get('set-cookie'), /HttpOnly/);
      challenge = await login();
      assert.equal((await verify(challenge, codes[0])).status, 401);
    });
    await t.test('password-only legacy sessions fail even if recorded', async () => {
      const token = jwt.sign({ id: 1, version: 0, jti: crypto.randomUUID() }, process.env.JWT_SECRET, { expiresIn: '1h' });
      await db.query("INSERT INTO auth_sessions(user_id,token_hash,issued_at,expires_at) VALUES(1,$1,NOW(),NOW()+INTERVAL '1 hour')", [crypto.createHash('sha256').update(token).digest('hex')]);
      assert.equal(await protectedStatus(token), 401);
    });
    await t.test('expired and password-version-stale challenges fail', async () => {
      await db.query("UPDATE mfa_challenges SET expires_at=NOW()-INTERVAL '1 second' WHERE user_id=1");
      assert.equal((await verify(challenge, codes[1])).status, 401);
      challenge = await login();
      await db.query('UPDATE users SET auth_version=auth_version+1 WHERE id=1');
      assert.equal((await verify(challenge, codes[1])).status, 401);
      assert.equal(await protectedStatus(enrolled.body.token), 401);
    });
    await t.test('account attempt limits survive new password challenges', async () => {
      await db.query('UPDATE user_mfa SET failed_attempts=0,locked_until=NULL WHERE user_id=1');
      challenge = await login();
      for (let n = 0; n < 5; n++) {
        assert.equal((await verify(challenge, 'incorrect')).status, 401);
        if (n < 4) challenge = await login();
      }
      assert.equal((await login()).status, 429);
      assert.equal((await verify(challenge, codes[1])).status, 429);
      await db.query("UPDATE user_mfa SET locked_until=NOW()-INTERVAL '1 second' WHERE user_id=1");
      challenge = await login();
      assert.equal((await verify(challenge, codes[1])).status, 200);
    });
    await t.test('registration cannot bypass MFA', async () => {
      await db.query(`CREATE SEQUENCE test_user_ids START 10;
        ALTER TABLE users ALTER COLUMN id SET DEFAULT nextval('test_user_ids');
        ALTER TABLE users ADD COLUMN billing_country TEXT;
        CREATE TABLE settings(key TEXT,value TEXT);
        CREATE TABLE plans(id INTEGER PRIMARY KEY,name TEXT,price NUMERIC,status TEXT,created_at TIMESTAMPTZ DEFAULT NOW());
        INSERT INTO plans VALUES(1,'Free',0,'active',NOW());
        CREATE TABLE subscriptions(user_id INTEGER,plan_id INTEGER,status TEXT,start_date DATE,auto_renew BOOLEAN);`);
      const response = await post('register', { firstName: 'New', lastName: 'User', email: 'new@example.test', password });
      assert.equal(response.status, 201, JSON.stringify(response.body));
      assert.equal(response.body.requiresMfa, true);
      assert.equal(response.body.token, null);
      assert.equal(response.headers.get('set-cookie'), null);
      const sessions = await db.query('SELECT id FROM auth_sessions WHERE user_id=$1', [response.body.user.id]);
      assert.equal(sessions.rowCount, 0);
    });
    if (process.argv.includes('--browser')) await t.test('browser enrollment displays recovery codes before redirecting', async () => {
      await db.query('DELETE FROM rate_limit_buckets');
      const { chromium } = require('../backend/node_modules/playwright');
      const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true });
      try {
        const page = await browser.newPage();
        await page.goto(origin + '/pages/auth/login.html');
        await page.evaluate(value => { window.SyncVCardApiOrigin = value; }, origin);
        await page.fill('#loginEmail', 'mfa3@example.test');
        await page.fill('#passwordInput', password);
        await page.click('#loginForm [type=submit]');
        await page.waitForSelector('#mfaSecret:visible');
        const setupSecret = await page.textContent('#mfaSecret');
        await page.fill('#mfaCode', mfa.otp(setupSecret, Math.floor(Date.now() / 30000)));
        await page.click('#mfaForm [type=submit]');
        await page.waitForSelector('#mfaRecovery:visible');
        assert.equal((await page.textContent('#mfaRecoveryCodes')).trim().split('\n').length, 10);
        await page.click('#mfaContinue');
        await page.waitForURL('**/pages/user/dashboard.html');
      } finally { await browser.close(); }
    });
  } finally {
    if (server) await new Promise(resolve => server.close(resolve));
    pool.query = originalQuery; pool.connect = originalConnect;
    if (oldKey === undefined) delete process.env.MFA_ENCRYPTION_KEY; else process.env.MFA_ENCRYPTION_KEY = oldKey;
    await db.end();
    await originalQuery(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await pool.end();
  }
});
