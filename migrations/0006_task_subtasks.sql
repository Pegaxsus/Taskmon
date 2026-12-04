ALTER TABLE tasks ADD COLUMN subtasks TEXT NOT NULL DEFAULT '[]'
 CHECK(json_valid(subtasks) AND json_type(subtasks)='array');
