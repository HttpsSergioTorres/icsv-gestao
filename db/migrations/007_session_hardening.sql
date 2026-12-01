ALTER TABLE icsv_sessions ADD COLUMN kids_locked boolean NOT NULL DEFAULT false;

UPDATE icsv_sessions s SET kids_locked = true
FROM icsv_account_access a JOIN icsv_records p ON p.id = a.profile_id
WHERE a.id = s.assignment_id AND a.user_id = s.user_id
  AND p.resource = 'perfis' AND p.data->'permissoes' ? 'kids:play';

CREATE TABLE icsv_site_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  headquarters_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT
);

INSERT INTO icsv_site_settings (headquarters_id)
SELECT id FROM icsv_records
WHERE resource = 'congregacoes' AND deleted_at IS NULL
  AND lower(data->>'nome') IN ('icsv san vale', 'sede campo san vale')
ORDER BY (data->>'ativo' = 'true') DESC, (lower(data->>'nome') = 'icsv san vale') DESC, created_at, id LIMIT 1;
