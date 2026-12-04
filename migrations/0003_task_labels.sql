ALTER TABLE tasks ADD COLUMN labels TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(labels) AND json_type(labels)='array');
