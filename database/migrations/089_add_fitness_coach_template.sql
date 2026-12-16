BEGIN;
INSERT INTO vcard_templates (name,description,preview_url,template_json,is_public)
SELECT 'Fitness Coach','Neon lime fitness trainer profile with services, products, gallery and appointment booking.',
  '../public-vcard/final-23-fitness-coach.html',
  '{"finalized":true,"designKey":"fitness-coach","category":"Health & Fitness","layout":"final-23","colors":{"primary":"#111315","accent":"#a2ff00"}}'::jsonb,TRUE
WHERE NOT EXISTS (SELECT 1 FROM vcard_templates WHERE template_json->>'designKey'='fitness-coach');
UPDATE plans SET features=jsonb_set(features,'{templateIds}',
  (features->'templateIds') || to_jsonb((SELECT id FROM vcard_templates WHERE template_json->>'designKey'='fitness-coach' ORDER BY id LIMIT 1)),TRUE)
WHERE jsonb_typeof(features)='object' AND jsonb_typeof(features->'templateIds')='array'
  AND features->'templateIds' @> '[8]'::jsonb
  AND NOT features->'templateIds' @> jsonb_build_array((SELECT id FROM vcard_templates WHERE template_json->>'designKey'='fitness-coach' ORDER BY id LIMIT 1));
COMMIT;
