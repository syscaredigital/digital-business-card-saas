BEGIN;
INSERT INTO vcard_templates (name,description,preview_url,template_json,is_public)
SELECT 'Teachers & Tutors','Dark navy education VCard with teaching services, courses, products and appointments.',
  '../public-vcard/final-22-teachers-tutors.html',
  '{"finalized":true,"designKey":"teachers-tutors","category":"Education & Training","layout":"final-22","colors":{"primary":"#061622","accent":"#d8c57d"}}'::jsonb,TRUE
WHERE NOT EXISTS (SELECT 1 FROM vcard_templates WHERE template_json->>'designKey'='teachers-tutors');
UPDATE plans SET features=jsonb_set(features,'{templateIds}',
  (features->'templateIds') || to_jsonb((SELECT id FROM vcard_templates WHERE template_json->>'designKey'='teachers-tutors' ORDER BY id LIMIT 1)),TRUE)
WHERE jsonb_typeof(features)='object' AND jsonb_typeof(features->'templateIds')='array'
  AND (features->'templateIds') @> '[8]'::jsonb
  AND NOT (features->'templateIds') @> jsonb_build_array((SELECT id FROM vcard_templates WHERE template_json->>'designKey'='teachers-tutors' ORDER BY id LIMIT 1));
COMMIT;
