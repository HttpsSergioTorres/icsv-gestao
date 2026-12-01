CREATE TABLE icsv_conecta_profiles (
  public_id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  congregation_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  details jsonb NOT NULL CHECK (jsonb_typeof(details) = 'object'),
  visible_fields text[] NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT false,
  listed boolean NOT NULL DEFAULT false CHECK (NOT listed OR active),
  opted_in_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, congregation_id)
);

CREATE INDEX icsv_conecta_profiles_scope ON icsv_conecta_profiles (congregation_id) WHERE active;

CREATE TABLE icsv_conecta_companies (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  congregation_id uuid NOT NULL,
  name text NOT NULL,
  sector text NOT NULL,
  services text NOT NULL,
  contact text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner_id, congregation_id) REFERENCES icsv_conecta_profiles(user_id, congregation_id),
  UNIQUE (id, owner_id, congregation_id)
);

CREATE INDEX icsv_conecta_companies_scope ON icsv_conecta_companies (congregation_id, active);

CREATE TABLE icsv_conecta_opportunities (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  congregation_id uuid NOT NULL,
  company_id uuid,
  title text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('emprego', 'estagio', 'servico', 'capacitacao')),
  description text NOT NULL,
  requirements text NOT NULL,
  status text NOT NULL CHECK (status IN ('aberta', 'preenchida', 'encerrada')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (owner_id, congregation_id) REFERENCES icsv_conecta_profiles(user_id, congregation_id),
  FOREIGN KEY (company_id, owner_id, congregation_id) REFERENCES icsv_conecta_companies(id, owner_id, congregation_id),
  UNIQUE (id, congregation_id)
);

CREATE INDEX icsv_conecta_opportunities_scope ON icsv_conecta_opportunities (congregation_id, status, created_at DESC);

CREATE TABLE icsv_conecta_interests (
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  opportunity_id uuid NOT NULL,
  user_id uuid NOT NULL,
  congregation_id uuid NOT NULL,
  contact text NOT NULL,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (opportunity_id, congregation_id) REFERENCES icsv_conecta_opportunities(id, congregation_id),
  FOREIGN KEY (user_id, congregation_id) REFERENCES icsv_conecta_profiles(user_id, congregation_id),
  PRIMARY KEY (opportunity_id, user_id)
);

CREATE INDEX icsv_conecta_interests_applicant ON icsv_conecta_interests (user_id, congregation_id);
