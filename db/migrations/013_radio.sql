CREATE TABLE icsv_radio_settings (
  congregation_id uuid PRIMARY KEY REFERENCES icsv_records(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  stream_url text CHECK (stream_url LIKE 'https://%' AND char_length(stream_url) <= 2048),
  enabled boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_by uuid REFERENCES icsv_records(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT enabled OR stream_url IS NOT NULL)
);

UPDATE icsv_records p
SET data = jsonb_set(p.data, '{permissoes}', p.data->'permissoes' || jsonb_build_array(access.grant_name))
FROM (VALUES
  ('10000000-0000-4000-8000-000000000001'::uuid, 'radio:manage'),
  ('10000000-0000-4000-8000-000000000007'::uuid, 'radio:listen'),
  ('10000000-0000-4000-8000-000000000010'::uuid, 'radio:listen')
) AS access(id, grant_name)
WHERE p.id = access.id AND p.resource = 'perfis' AND p.deleted_at IS NULL
  AND NOT (p.data->'permissoes' ? access.grant_name);
