CREATE TABLE icsv_kids_classes (
  id uuid PRIMARY KEY,
  congregation_id uuid NOT NULL REFERENCES icsv_records(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, congregation_id)
);

CREATE UNIQUE INDEX icsv_kids_class_name ON icsv_kids_classes (congregation_id, lower(name));

CREATE TABLE icsv_kids_class_staff (
  class_id uuid NOT NULL REFERENCES icsv_kids_classes(id),
  user_id uuid NOT NULL REFERENCES icsv_records(id),
  PRIMARY KEY (class_id, user_id)
);

CREATE TABLE icsv_kids_enrollments (
  class_id uuid NOT NULL REFERENCES icsv_kids_classes(id),
  child_id uuid NOT NULL REFERENCES icsv_records(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  removed_at timestamptz,
  PRIMARY KEY (class_id, child_id)
);

CREATE INDEX icsv_kids_enrollment_child ON icsv_kids_enrollments (child_id) WHERE removed_at IS NULL;

CREATE TABLE icsv_kids_activities (
  id uuid PRIMARY KEY,
  class_id uuid NOT NULL REFERENCES icsv_kids_classes(id),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  starts_at timestamptz NOT NULL,
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 500),
  created_by uuid NOT NULL REFERENCES icsv_records(id),
  UNIQUE (id, class_id)
);

CREATE INDEX icsv_kids_activities_class_start ON icsv_kids_activities (class_id, starts_at);

CREATE TABLE icsv_kids_attendance (
  activity_id uuid NOT NULL,
  class_id uuid NOT NULL,
  child_id uuid NOT NULL,
  present boolean NOT NULL,
  marked_by uuid NOT NULL REFERENCES icsv_records(id),
  marked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (activity_id, child_id),
  FOREIGN KEY (activity_id, class_id) REFERENCES icsv_kids_activities (id, class_id),
  FOREIGN KEY (class_id, child_id) REFERENCES icsv_kids_enrollments (class_id, child_id)
);
