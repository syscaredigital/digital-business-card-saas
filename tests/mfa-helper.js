// Workflow fixtures complete the real MFA endpoint; security assertions live in mfa.test.js.
const crypto = require('node:crypto');
const pool = require('../backend/config/database.config');
const mfa = require('../backend/services/mfa.service');
process.env.MFA_ENCRYPTION_KEY ||= crypto.randomBytes(32).toString('hex');

async function recoveryCode(email) {
  const code = crypto.randomBytes(10).toString('hex');
  await pool.query(`UPDATE user_mfa SET recovery_hashes=recovery_hashes || $2::jsonb
    WHERE user_id=(SELECT id FROM users WHERE LOWER(email)=LOWER($1))`,
  [email, JSON.stringify([crypto.createHash('sha256').update(code).digest('hex')])]);
  return code;
}
async function complete(origin, response, credentials, headers = {}) {
  if (!response.body.mfaRequired && !response.body.requiresMfa) return response;
  if (response.body.requiresReview) return response;
  const post = async (route, body) => {
    const result = await fetch(origin + '/api/auth/' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
    return { status: result.status, body: await result.json(), headers: result.headers };
  };
  const challenge = response.body.requiresMfa ? await post('login', credentials) : response;
  if (!challenge.body.mfaRequired) throw new Error('MFA fixture login failed: ' + JSON.stringify(challenge.body));
  const code = challenge.body.setup ? mfa.otp(challenge.body.setup.secret, Math.floor(Date.now() / 30000)) : await recoveryCode(credentials.email);
  const verified = await post('mfa/verify', { challengeToken: challenge.body.challengeToken, code });
  if (verified.status !== 200) throw new Error('MFA fixture verification failed: ' + JSON.stringify(verified.body));
  return { ...verified, status: response.status, body: { ...response.body, ...verified.body } };
}
async function browser(page) {
  await page.waitForSelector('#mfaForm:visible');
  const email = await page.inputValue('#loginEmail');
  const setup = await page.locator('#mfaSetup').isVisible();
  const code = setup ? mfa.otp(await page.textContent('#mfaSecret'), Math.floor(Date.now() / 30000)) : await recoveryCode(email);
  await page.fill('#mfaCode', code);
  await page.click('#mfaForm [type=submit]');
  if (setup) await page.click('#mfaContinue');
}
module.exports = { complete, browser };
