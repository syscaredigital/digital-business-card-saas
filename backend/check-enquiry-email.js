// Run on the application server with its production environment. Sends no email.
require('./config/environment');
const db = require('./config/database.config');
const mail = require('./services/email.service');

async function main() {
  console.log('In-process email worker:', process.env.NOTIFICATION_JOBS === 'true' ? 'enabled' : 'disabled (external scheduler required)');
  try {
    await mail.verifyConnection();
    console.log('SMTP authentication: OK (does not prove inbox delivery)');
  } catch (error) {
    console.log('SMTP authentication failed:', error.code || error.name, error.responseCode || '');
    process.exitCode = 1;
  }
  const triggers = await db.query("SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid='notifications'::regclass AND NOT tgisinternal");
  console.log('Notification triggers:', JSON.stringify(triggers.rows));
  const queue = await db.query(`SELECT status,last_error,COUNT(*)::int AS total,
    MIN(created_at) AS oldest,MAX(sent_at) AS latest_sent
    FROM email_outbox GROUP BY status,last_error ORDER BY status`);
  console.log('Email queue summary:', JSON.stringify(queue.rows, null, 2));
  const recent = await db.query(`SELECT n.id AS notification_id,n.created_at,
    u.status AS account_status,COALESCE(s.email_notifications,TRUE) AS email_enabled,
    e.id AS email_id,e.status,e.attempts,e.last_error,e.available_at,e.sent_at,
    CASE WHEN e.recipient_email IS NULL THEN 'account email' ELSE 'vcard email' END AS destination
    FROM notifications n JOIN users u ON u.id=n.user_id
    LEFT JOIN user_settings s ON s.user_id=u.id
    LEFT JOIN email_outbox e ON e.dedup_key IN ('notification:'||n.id::text,'notification:'||n.id::text||':vcard')
    WHERE n.type='enquiry' ORDER BY n.id DESC,e.id DESC LIMIT 20`);
  console.log('Recent enquiry delivery:', JSON.stringify(recent.rows, null, 2));
  console.log('pending: waiting/retrying; failed: inspect last_error; no email_id: not queued; sent: SMTP accepted, check mailbox/spam/provider delivery logs.');
}
main().catch(error => {
  console.error('Diagnostic failed:', error.code || error.name);
  process.exitCode = 1;
}).finally(() => db.end());
