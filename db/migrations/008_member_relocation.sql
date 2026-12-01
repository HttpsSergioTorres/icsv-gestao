ALTER TABLE icsv_member_publications DROP CONSTRAINT icsv_member_publications_pkey;

ALTER TABLE icsv_member_publications
  ADD PRIMARY KEY (event_id, starts_at, congregation_id);
