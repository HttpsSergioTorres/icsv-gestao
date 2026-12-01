INSERT INTO icsv_records (id, resource, data) VALUES
  ('10000000-0000-4000-8000-000000000016', 'perfis', '{"nome":"Professor Kids","escopo":"congregacao","ativo":true,"permissoes":["kids:staff"]}'),
  ('10000000-0000-4000-8000-000000000017', 'perfis', '{"nome":"Gestão de transparência","escopo":"congregacao","ativo":true,"permissoes":["finance:report","finance:review","finance:publish"]}')
ON CONFLICT (id) DO NOTHING;

UPDATE icsv_records p SET data = jsonb_set(data, '{permissoes}', (
  SELECT jsonb_agg(DISTINCT grant_name)
  FROM jsonb_array_elements_text(coalesce(p.data->'permissoes', '[]'::jsonb) || added.grants) AS grant_name
))
FROM (VALUES
  ('10000000-0000-4000-8000-000000000001'::uuid, '["member:read","member:manage","finance:review","finance:publish","conecta:use","conecta:manage"]'::jsonb),
  ('10000000-0000-4000-8000-000000000002'::uuid, '["member:manage"]'::jsonb),
  ('10000000-0000-4000-8000-000000000007'::uuid, '["member:read","conecta:use"]'::jsonb),
  ('10000000-0000-4000-8000-000000000010'::uuid, '["member:read","conecta:use"]'::jsonb)
) AS added(id, grants)
WHERE p.id = added.id AND p.resource = 'perfis';
