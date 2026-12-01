ALTER TABLE icsv_kids_invites ADD CONSTRAINT icsv_kids_invite_scope
  UNIQUE (id, congregation_id, child_id);

ALTER TABLE icsv_kids_links
  ADD CONSTRAINT icsv_kids_invite_used_once UNIQUE (invite_id),
  ADD CONSTRAINT icsv_kids_link_invite_scope
    FOREIGN KEY (invite_id, congregation_id, child_id)
    REFERENCES icsv_kids_invites (id, congregation_id, child_id),
  ADD CONSTRAINT icsv_kids_link_guardian UNIQUE (id, guardian_id);

ALTER TABLE icsv_kids_acceptances ADD CONSTRAINT icsv_kids_acceptance_guardian
  FOREIGN KEY (link_id, guardian_id) REFERENCES icsv_kids_links (id, guardian_id);
