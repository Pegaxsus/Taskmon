ALTER TABLE tasks ADD COLUMN assignee_ids TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(assignee_ids) AND json_type(assignee_ids)='array');
ALTER TABLE tasks ADD COLUMN description_rich TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(description_rich) AND json_type(description_rich)='array');
UPDATE tasks SET assignee_ids=json_array(assignee_id) WHERE assignee_id IS NOT NULL;
UPDATE tasks SET description_rich=json_array(json_object('text',description)) WHERE description<>'';
CREATE TABLE task_assignees (
 task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY(task_id,user_id)
);
CREATE INDEX task_assignees_user ON task_assignees(user_id,task_id);
INSERT INTO task_assignees(task_id,user_id) SELECT t.id,j.value FROM tasks t,json_each(t.assignee_ids) j;
CREATE TRIGGER task_assignees_insert AFTER INSERT ON tasks BEGIN
 UPDATE tasks SET assignee_ids=json_array(NEW.assignee_id) WHERE id=NEW.id AND NEW.assignee_id IS NOT NULL AND json_array_length(NEW.assignee_ids)=0;
 INSERT OR IGNORE INTO task_assignees(task_id,user_id) SELECT NEW.id,j.value FROM tasks t,json_each(t.assignee_ids) j WHERE t.id=NEW.id;
END;
CREATE TRIGGER task_assignees_update AFTER UPDATE OF assignee_ids ON tasks BEGIN
 DELETE FROM task_assignees WHERE task_id=NEW.id;
 INSERT INTO task_assignees(task_id,user_id) SELECT NEW.id,value FROM json_each(NEW.assignee_ids);
END;
CREATE TRIGGER task_assignee_legacy_update AFTER UPDATE OF assignee_id ON tasks
 WHEN NEW.assignee_id IS NOT OLD.assignee_id AND NEW.assignee_ids=OLD.assignee_ids BEGIN
 UPDATE tasks SET assignee_ids=CASE WHEN NEW.assignee_id IS NULL THEN '[]' ELSE json_array(NEW.assignee_id) END WHERE id=NEW.id;
END;
CREATE TABLE task_comments (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 task_id TEXT NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
 author_id TEXT NOT NULL REFERENCES users(id),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 4000),
 created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
 seen_by TEXT REFERENCES users(id), seen_at TEXT,
 version INTEGER NOT NULL DEFAULT 1,
 CHECK((seen_by IS NULL AND seen_at IS NULL) OR (seen_by IS NOT NULL AND seen_at IS NOT NULL))
);
CREATE INDEX task_comments_task ON task_comments(task_id,id DESC);
ALTER TABLE audit_log ADD COLUMN board_id TEXT;
ALTER TABLE audit_log ADD COLUMN details TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(details));
CREATE INDEX audit_log_board ON audit_log(board_id,id DESC);
-- Recover the association for historical events where the target still exists.
UPDATE audit_log SET board_id=target_id WHERE action LIKE 'board.%' AND EXISTS(SELECT 1 FROM boards WHERE id=target_id);
UPDATE audit_log SET board_id=(SELECT board_id FROM tasks WHERE id=target_id) WHERE action LIKE 'task.%';
