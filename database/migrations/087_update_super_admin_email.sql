-- Move the legacy platform mailbox to the verified .com address.
-- This is intentionally conditional so separately managed administrator accounts are untouched.
UPDATE settings
SET value = 'info@syncecard.com', updated_at = NOW()
WHERE key = 'site_email' AND LOWER(TRIM(value)) = 'info@syncecard.lk';

UPDATE users AS u
SET email = 'info@syncecard.com', updated_at = NOW()
FROM roles AS r
WHERE u.role_id = r.id
  AND r.name = 'super_admin'
  AND LOWER(TRIM(u.email)) = 'info@syncecard.lk'
  AND NOT EXISTS (
    SELECT 1 FROM users AS existing
    WHERE LOWER(existing.email) = 'info@syncecard.com'
      AND existing.id <> u.id
  );
