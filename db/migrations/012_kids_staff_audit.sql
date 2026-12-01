ALTER TABLE icsv_kids_class_staff
  ADD COLUMN assigned_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN assigned_by uuid REFERENCES icsv_records(id),
  ADD COLUMN removed_at timestamptz,
  ADD COLUMN removed_by uuid REFERENCES icsv_records(id);
