const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const pool = require("../config/database.config");
const { signingSecret } = require('../config/environment');
const { normalizeCurrency } = require("../config/currencies");
const { getRate } = require("../services/exchange-rate.service");
const browserSession = require('../helpers/browser-session');
const mfa = require('../services/mfa.service');

function splitName(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return {
    firstName: parts.shift() || "",
    lastName: parts.join(" "),
  };
}

function toSafeUser(row) {
  const { firstName, lastName } = splitName(row.name);
  return {
    id: row.id,
    firstName,
    lastName,
    name: row.name,
    email: row.email,
    phoneNumber: row.phone || null,
    companyName: row.company_name || null,
    preferredCurrency: row.preferred_currency || "LKR",
    role: row.role || "user",
    status: row.status,
    createdAt: row.created_at,
    authVersion: row.auth_version || 0,
  };
}

function createToken(user, mfaVerified = false) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role || "user", version: user.authVersion || 0, jti: crypto.randomUUID(), mfa: mfaVerified },
    signingSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

async function recordSession(token, userId, req, db = pool) {
  const payload = jwt.decode(token) || {};
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const issuedAt = payload.iat ? new Date(payload.iat * 1000) : new Date();
  const expiresAt = payload.exp ? new Date(payload.exp * 1000) : new Date(Date.now() + 7 * 86400000);
  await db.query(
    `INSERT INTO auth_sessions (user_id, token_hash, issued_at, expires_at, ip_address, user_agent)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (token_hash) DO NOTHING`,
    [userId, tokenHash, issuedAt, expiresAt, req.ip || null, req.get("user-agent") || null]
  );
}

exports.register = async (req, res, next) => {
  const client = await pool.connect().catch(next);
  if (!client) return;

  try {
    const { firstName, lastName, email, password, phoneNumber, companyName } = req.body;
    const preferredCurrency = normalizeCurrency(req.body.currency || "LKR");
    const billingCountry = require('../services/package-pricing.service').normalizeCountry(req.body.billingCountry || 'LK');
    if (!billingCountry) return res.status(400).json({ message: 'Select a valid billing country' });
    const referralCode = String(req.body.referralCode || "").trim().toUpperCase();

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ message: "Missing required fields" });
    }
    if (!preferredCurrency) {
      return res.status(400).json({ message: "Select a valid ISO 4217 currency" });
    }
    await getRate(preferredCurrency);

    const normalizedEmail = String(email).toLowerCase().trim();
    const fullName = `${String(firstName).trim()} ${String(lastName).trim()}`.trim();

    await client.query("BEGIN");

    const existing = await client.query(
      "SELECT id FROM users WHERE LOWER(email) = $1 LIMIT 1",
      [normalizedEmail]
    );
    if (existing.rowCount) {
      await client.query("ROLLBACK");
      return res.status(409).json({ message: "Email already registered" });
    }

    const roleResult = await client.query(
      "SELECT id FROM roles WHERE name = 'user' LIMIT 1"
    );
    if (!roleResult.rowCount) {
      throw new Error("The user role is missing. Run the database seeds first.");
    }

    let companyId = null;
    if (companyName && String(companyName).trim()) {
      const companyResult = await client.query(
        `INSERT INTO companies (name, email)
         VALUES ($1, $2)
         RETURNING id`,
        [String(companyName).trim(), normalizedEmail]
      );
      companyId = companyResult.rows[0].id;
    }

    const reviewSetting = await client.query("SELECT value FROM settings WHERE key='manual_signup_review' LIMIT 1");
    const requiresReview = String(reviewSetting.rows[0]?.value || "false").toLowerCase() === "true";
    const accountStatus = requiresReview ? "pending" : "active";
    const hashedPassword = await bcrypt.hash(String(password), 10);
    const result = await client.query(
      `INSERT INTO users (company_id, role_id, name, email, password, phone, preferred_currency, status, billing_country)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, name, email, phone, preferred_currency, status, created_at`,
      [
        companyId,
        roleResult.rows[0].id,
        fullName,
        normalizedEmail,
        hashedPassword,
        phoneNumber || null,
        preferredCurrency,
        accountStatus,
        billingCountry,
      ]
    );

    const freePlan = await client.query(
      `SELECT id, name FROM plans
       WHERE status = 'active' AND price = 0
       ORDER BY (LOWER(name) = 'free') DESC, created_at, id LIMIT 1`
    );
    if (!freePlan.rowCount) throw new Error("An active free plan is required before users can register.");
    await client.query(
      `INSERT INTO subscriptions (user_id, plan_id, status, start_date, auto_renew)
       VALUES ($1, $2, 'active', CURRENT_DATE, FALSE)`,
      [result.rows[0].id, freePlan.rows[0].id]
    );

    let referral = null;
    if (referralCode) {
      const affiliate = await client.query(
        `SELECT ap.id,ap.user_id,u.name FROM affiliate_profiles ap JOIN users u ON u.id=ap.user_id
         WHERE UPPER(ap.referral_code)=UPPER($1) AND ap.status='active' FOR SHARE`, [referralCode]
      );
      if (!affiliate.rowCount) { await client.query("ROLLBACK"); return res.status(400).json({ message: "This referral link is invalid or no longer active" }); }
      const referralResult = await client.query(
        `INSERT INTO affiliate_referrals(affiliate_id,referred_user_id,status) VALUES($1,$2,'pending') RETURNING id,status`,
        [affiliate.rows[0].id, result.rows[0].id]
      );
      referral = referralResult.rows[0];
      await client.query(`INSERT INTO notifications(user_id,title,message,type)
        VALUES($1,'New affiliate referral',$2,'affiliate')`, [affiliate.rows[0].user_id, `${fullName} registered using your referral link.`]);
    }

    const user = toSafeUser({
      ...result.rows[0],
      company_name: companyName ? String(companyName).trim() : null,
      role: "user",
    });
    const requiresMfa = mfa.required(user.role);
    const token = requiresReview || requiresMfa ? null : createToken(user);
    if (token) await recordSession(token, user.id, req, client);
    await client.query("COMMIT");
    res.status(201).json({
      user,
      subscription: { name: freePlan.rows[0].name, status: "active" },
      referral,
      requiresReview,
      requiresMfa,
      ...browserSession.issue(req, res, token),
      message: requiresReview
        ? "Your account was created and is waiting for administrator approval."
        : "Your account was created successfully. Sign in to set up two-step verification.",
    });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    if (err.code === "23505") {
      return res.status(409).json({ message: "Email already registered" });
    }
    next(err);
  } finally {
    client.release();
  }
};

exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: "Missing email or password" });
    }

    const result = await pool.query(
      `SELECT u.id, u.name, u.email, u.password, u.phone, u.status, u.auth_version,
              u.created_at,u.preferred_currency,r.name AS role,c.name AS company_name
       FROM users u
       LEFT JOIN roles r ON r.id = u.role_id
       LEFT JOIN companies c ON c.id = u.company_id
       WHERE LOWER(u.email) = $1
       LIMIT 1`,
      [String(email).toLowerCase().trim()]
    );
    const userRow = result.rows[0];

    if (!userRow || !(await bcrypt.compare(String(password), userRow.password || ""))) {
      return res.status(401).json({ message: "Invalid credentials" });
    }
    if (userRow.status !== "active") {
      return res.status(403).json({ message: "Account is not active" });
    }

    if (mfa.required(userRow.role)) {
      res.set('Cache-Control', 'no-store');
      return res.json(await mfa.begin(userRow));
    }

    await pool.query("UPDATE users SET last_login = NOW(), updated_at = NOW() WHERE id = $1", [
      userRow.id,
    ]);

    const user = toSafeUser(userRow);
    const token = createToken(user);
    await recordSession(token, user.id, req);
    res.json({ user, ...browserSession.issue(req, res, token) });
  } catch (err) {
    next(err);
  }
};

exports.verifyMfa = async (req, res, next) => {
  let client;
  try {
    client = await pool.connect();
    await client.query('BEGIN');
    const result = await mfa.verify(client, req.body?.challengeToken, req.body?.code);
    if (result.invalid) {
      await client.query('COMMIT');
      return res.status(401).json({ message: 'Incorrect or already used code. Try a new code or a recovery code.' });
    }
    const user = toSafeUser(result.user);
    const token = createToken(user, true);
    await recordSession(token, user.id, req, client);
    await client.query('UPDATE users SET last_login=NOW(),updated_at=NOW() WHERE id=$1', [user.id]);
    await client.query('COMMIT');
    res.set('Cache-Control', 'no-store');
    res.json({ user, recoveryCodes: result.recoveryCodes, ...browserSession.issue(req, res, token) });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error.status) return res.status(error.status).json({ message: error.message });
    next(error);
  } finally { if (client) client.release(); }
};

exports.logout = async (req, res, next) => {
  let client;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const payload = req.authPayload || {};
    const issuedAt = payload.iat ? new Date(payload.iat * 1000) : new Date();
    const expiresAt = payload.exp ? new Date(payload.exp * 1000) : new Date();
    const session = await client.query(
      `INSERT INTO auth_sessions (user_id, token_hash, issued_at, expires_at, revoked_at, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, NOW(), $5, $6)
       ON CONFLICT (token_hash) DO UPDATE SET revoked_at = COALESCE(auth_sessions.revoked_at, NOW())
       RETURNING id, revoked_at`,
      [req.user.id, req.authTokenHash, issuedAt, expiresAt, req.ip || null, req.get("user-agent") || null]
    );
    await client.query(
      `INSERT INTO activity_logs (user_id, action, resource_type, resource_id, metadata, ip_address, user_agent)
       VALUES ($1, 'auth.logout', 'auth_session', $2, $3::jsonb, $4, $5)`,
      [req.user.id, session.rows[0].id, JSON.stringify({ role: req.user.role }), req.ip || null, req.get("user-agent") || null]
    );
    await client.query("DELETE FROM auth_sessions WHERE expires_at < NOW() - INTERVAL '30 days'");
    await client.query("COMMIT");
    browserSession.clear(res);
    res.json({ message: "Signed out successfully" });
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => {});
    next(error);
  } finally {
    if (client) client.release();
  }
};
