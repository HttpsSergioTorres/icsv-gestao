CREATE TABLE icsv_member_publications (
  event_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  starts_at timestamptz NOT NULL,
  congregation_id uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  title text NOT NULL,
  location text NOT NULL DEFAULT '',
  theme text NOT NULL DEFAULT '',
  preacher text NOT NULL DEFAULT '',
  bible_references text NOT NULL DEFAULT '',
  summary text NOT NULL DEFAULT '',
  photo_url text NULL,
  photo_authorized boolean NOT NULL DEFAULT false,
  recording_url text NULL,
  published boolean NOT NULL DEFAULT false,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_by uuid NOT NULL REFERENCES icsv_records(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, starts_at)
);

CREATE INDEX icsv_member_publications_congregation
  ON icsv_member_publications (congregation_id, starts_at);
