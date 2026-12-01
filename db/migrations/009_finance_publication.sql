CREATE TABLE icsv_finance_publications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  congregation_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'rascunho' CHECK (status IN (
    'rascunho', 'em_revisao', 'aprovado', 'publicado', 'devolvido', 'retirado'
  )),
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  created_by uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz,
  CHECK (period_start <= period_end),
  CHECK ((status IN ('publicado', 'retirado')) = (published_at IS NOT NULL))
);

CREATE UNIQUE INDEX icsv_finance_publications_active_period
  ON icsv_finance_publications (congregation_id, period_start, period_end)
  WHERE status IN ('rascunho', 'em_revisao', 'aprovado', 'publicado');

CREATE INDEX icsv_finance_publications_congregation
  ON icsv_finance_publications (congregation_id, period_end DESC, created_at DESC);

CREATE TABLE icsv_finance_publication_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  publication_id uuid NOT NULL REFERENCES icsv_finance_publications(id) ON DELETE RESTRICT,
  actor_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  action text NOT NULL CHECK (action IN ('criar', 'enviar', 'aprovar', 'devolver', 'publicar', 'retirar')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX icsv_finance_publication_events_publication ON icsv_finance_publication_events (publication_id);
