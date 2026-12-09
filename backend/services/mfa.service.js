const crypto = require('crypto');
const QRCode = require('qrcode');
const pool = require('../config/database.config');

const required = role => ['super_admin', 'company_admin', 'user', 'user_admin', 'admin', 'super-admin', 'superadmin', 'super'].includes(String(role || 'user').toLowerCase());
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
function key() {
  if (!/^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || '')) throw new Error('MFA_ENCRYPTION_KEY must contain 32 random bytes encoded as 64 hex characters');
  return Buffer.from(process.env.MFA_ENCRYPTION_KEY, 'hex');
}
function encrypt(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}
function decrypt(value) {
  const data = Buffer.from(value, 'base64');
  const cipher = crypto.createDecipheriv('aes-256-gcm', key(), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]).toString('utf8');
}
function base32(bytes) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, output = '';
  for (const byte of bytes) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { bits -= 5; output += alphabet[(value >>> bits) & 31]; }
  }
  if (bits) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
function otp(secret, counter) {
  let bits = 0, value = 0;
  const bytes = [];
  for (const char of secret) {
    value = (value << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(char); bits += 5;
    if (bits >= 8) { bits -= 8; bytes.push((value >>> bits) & 255); }
  }
  const message = Buffer.alloc(8); message.writeBigUInt64BE(BigInt(counter));
  const digest = crypto.createHmac('sha1', Buffer.from(bytes)).update(message).digest();
  const offset = digest[19] & 15;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
function verifyOtp(secret, code, lastCounter, now = Date.now()) {
  if (!/^\d{6}$/.test(code)) return null;
  const current = Math.floor(now / 30000);
  for (const counter of [current, current - 1, current + 1]) {
    if (counter > Number(lastCounter) && crypto.timingSafeEqual(Buffer.from(otp(secret, counter)), Buffer.from(code))) return counter;
  }
  return null;
}
function failure(message, status = 401) { return Object.assign(new Error(message), { status }); }

async function begin(user) {
  key();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = (await client.query('SELECT auth_version,status FROM users WHERE id=$1 FOR UPDATE', [user.id])).rows[0];
    if (!current || current.status !== 'active' || current.auth_version !== (user.auth_version || 0)) throw failure('Please sign in again.');
    await client.query('INSERT INTO user_mfa(user_id) VALUES($1) ON CONFLICT DO NOTHING', [user.id]);
    const state = (await client.query('SELECT * FROM user_mfa WHERE user_id=$1', [user.id])).rows[0];
    if (state.locked_until && new Date(state.locked_until) > new Date()) throw failure('Too many incorrect codes. Try again in 15 minutes.', 429);
    const token = crypto.randomBytes(32).toString('hex');
    const secret = state.enabled_at ? null : base32(crypto.randomBytes(20));
    const setup = secret ? {
      secret,
      qrCode: await QRCode.toDataURL(`otpauth://totp/${encodeURIComponent('Sync E-Card:' + user.email)}?secret=${secret}&issuer=Sync%20E-Card&algorithm=SHA1&digits=6&period=30`),
    } : undefined;
    await client.query(`INSERT INTO mfa_challenges(user_id,token_hash,auth_version,pending_secret,expires_at)
      VALUES($1,$2,$3,$4,NOW()+INTERVAL '5 minutes') ON CONFLICT(user_id) DO UPDATE SET
      token_hash=EXCLUDED.token_hash,auth_version=EXCLUDED.auth_version,pending_secret=EXCLUDED.pending_secret,
      expires_at=EXCLUDED.expires_at,created_at=NOW()`, [user.id, hash(token), current.auth_version, secret ? encrypt(secret) : null]);
    await client.query('COMMIT');
    return { mfaRequired: true, challengeToken: token, setup, expiresIn: 300 };
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
}

// Caller owns the transaction, so consuming the factor and issuing the session are atomic.
async function verify(client, token, code) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token) || typeof code !== 'string' || code.length > 64) throw failure('Invalid verification request.', 400);
  const found = await client.query('SELECT user_id FROM mfa_challenges WHERE token_hash=$1', [hash(token)]);
  if (!found.rowCount) throw failure('Verification expired. Please sign in again.');
  const user = (await client.query(`SELECT u.*,r.name AS role,c.name AS company_name FROM users u
    LEFT JOIN roles r ON r.id=u.role_id LEFT JOIN companies c ON c.id=u.company_id
    WHERE u.id=$1 FOR UPDATE OF u`, [found.rows[0].user_id])).rows[0];
  const challenge = (await client.query('SELECT * FROM mfa_challenges WHERE user_id=$1 AND token_hash=$2 AND expires_at>NOW()', [user.id, hash(token)])).rows[0];
  if (!challenge || user.status !== 'active' || challenge.auth_version !== user.auth_version) throw failure('Verification expired. Please sign in again.');
  const state = (await client.query('SELECT * FROM user_mfa WHERE user_id=$1', [user.id])).rows[0];
  if (state.locked_until && new Date(state.locked_until) > new Date()) throw failure('Too many incorrect codes. Try again in 15 minutes.', 429);
  const secret = decrypt(state.enabled_at ? state.secret : challenge.pending_secret);
  const counter = verifyOtp(secret, code.trim(), state.last_counter);
  const recoveryHash = hash(code.trim().toLowerCase());
  const recovery = Boolean(state.enabled_at && state.recovery_hashes.includes(recoveryHash));
  if (counter === null && !recovery) {
    await client.query(`UPDATE user_mfa SET failed_attempts=CASE WHEN locked_until<=NOW() THEN 1 ELSE failed_attempts+1 END,
      locked_until=CASE WHEN locked_until<=NOW() THEN NULL WHEN failed_attempts>=4 THEN NOW()+INTERVAL '15 minutes' ELSE NULL END WHERE user_id=$1`, [user.id]);
    return { invalid: true }; // Commit failed attempts; never roll them back.
  }
  const recoveryCodes = !state.enabled_at ? Array.from({ length: 10 }, () => crypto.randomBytes(10).toString('hex')) : undefined;
  const hashes = recoveryCodes ? recoveryCodes.map(hash) : state.recovery_hashes.filter(item => !recovery || item !== recoveryHash);
  await client.query(`UPDATE user_mfa SET secret=$2,enabled_at=COALESCE(enabled_at,NOW()),last_counter=$3,
    recovery_hashes=$4::jsonb,failed_attempts=0,locked_until=NULL WHERE user_id=$1`,
  [user.id, state.enabled_at ? state.secret : challenge.pending_secret, counter === null ? state.last_counter : counter, JSON.stringify(hashes)]);
  await client.query('DELETE FROM mfa_challenges WHERE user_id=$1', [user.id]);
  return { user, recoveryCodes };
}
module.exports = { required, begin, verify, otp, verifyOtp, base32, encrypt, decrypt };
