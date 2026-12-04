-- Initial schema for an empty database. Apply through Wrangler migrations.
PRAGMA foreign_keys = ON;
CREATE TABLE users (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 name TEXT NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('admin','member')),
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 must_change_password INTEGER NOT NULL DEFAULT 1,
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE sessions (
 token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE boards (
 id TEXT PRIMARY KEY, name TEXT NOT NULL,
 type TEXT NOT NULL DEFAULT 'shared' CHECK(type IN ('general','shared','personal')),
 owner_id TEXT NOT NULL REFERENCES users(id), created_by TEXT NOT NULL REFERENCES users(id),
 created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE UNIQUE INDEX one_personal_board ON boards(owner_id) WHERE type='personal';
CREATE UNIQUE INDEX one_general_board ON boards(type) WHERE type='general';
CREATE TABLE board_members (
 board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 role TEXT NOT NULL CHECK(role IN ('admin','editor','reader')),
 PRIMARY KEY(board_id,user_id)
);
CREATE INDEX board_members_user ON board_members(user_id,board_id);
CREATE TABLE board_columns (
 board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
 key TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
 is_done INTEGER NOT NULL DEFAULT 0 CHECK(is_done IN (0,1)),
 PRIMARY KEY(board_id,key), UNIQUE(board_id,position)
);
CREATE TABLE board_views (
 board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
 kind TEXT NOT NULL CHECK(kind IN ('kanban','list')),
 config TEXT NOT NULL DEFAULT '{}' CHECK(json_valid(config)), PRIMARY KEY(board_id,kind)
);
CREATE TABLE tasks (
 id TEXT PRIMARY KEY, board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
 title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', status TEXT NOT NULL,
 priority TEXT NOT NULL CHECK(priority IN ('low','medium','high')),
 assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL, due_date TEXT,
 position REAL NOT NULL DEFAULT 0, version INTEGER NOT NULL DEFAULT 1,
 created_by TEXT NOT NULL REFERENCES users(id),
 updated_at TEXT NOT NULL DEFAULT (datetime('now')),
 FOREIGN KEY(board_id,status) REFERENCES board_columns(board_id,key)
);
CREATE INDEX tasks_board ON tasks(board_id,status,position);
CREATE INDEX tasks_assignee ON tasks(assignee_id,board_id);
CREATE TABLE login_attempts (key TEXT PRIMARY KEY, attempts INTEGER NOT NULL, reset_at INTEGER NOT NULL);
CREATE TABLE audit_log (
 id INTEGER PRIMARY KEY AUTOINCREMENT, actor_id TEXT REFERENCES users(id),
 action TEXT NOT NULL, target_id TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TRIGGER board_defaults AFTER INSERT ON boards BEGIN
 INSERT INTO board_members(board_id,user_id,role) VALUES(NEW.id,NEW.owner_id,'admin');
 INSERT INTO board_columns(board_id,key,name,position,is_done) VALUES
  (NEW.id,'backlog','Ideas',0,0),(NEW.id,'todo','Por hacer',1,0),
  (NEW.id,'doing','En progreso',2,0),(NEW.id,'done','Completado',3,1);
 INSERT INTO board_views(board_id,kind) VALUES(NEW.id,'kanban'),(NEW.id,'list');
 INSERT OR IGNORE INTO board_members(board_id,user_id,role)
  SELECT NEW.id,id,'reader' FROM users WHERE NEW.type='general';
END;
CREATE TRIGGER user_defaults AFTER INSERT ON users BEGIN
 INSERT INTO boards(id,name,type,owner_id,created_by)
  VALUES('personal-'||NEW.id,'Mi tablero personal','personal',NEW.id,NEW.id);
 INSERT INTO boards(id,name,type,owner_id,created_by)
  SELECT 'general','Tablero general','general',NEW.id,NEW.id
  WHERE NEW.role='admin' AND NOT EXISTS(SELECT 1 FROM boards WHERE type='general');
 INSERT OR IGNORE INTO board_members(board_id,user_id,role)
  SELECT id,NEW.id,'reader' FROM boards WHERE type='general';
END;
CREATE TRIGGER private_members_insert BEFORE INSERT ON board_members
 WHEN EXISTS(SELECT 1 FROM boards WHERE id=NEW.board_id AND type='personal' AND owner_id<>NEW.user_id)
 BEGIN SELECT RAISE(ABORT,'Personal boards cannot be shared'); END;
CREATE TRIGGER private_members_update BEFORE UPDATE ON board_members
 WHEN EXISTS(SELECT 1 FROM boards WHERE id=NEW.board_id AND type='personal' AND owner_id<>NEW.user_id)
 BEGIN SELECT RAISE(ABORT,'Personal boards cannot be shared'); END;
CREATE TRIGGER owner_members_update BEFORE UPDATE ON board_members
 WHEN EXISTS(SELECT 1 FROM boards WHERE id=OLD.board_id AND owner_id=OLD.user_id)
 AND (NEW.role<>'admin' OR NEW.user_id<>OLD.user_id OR NEW.board_id<>OLD.board_id)
 BEGIN SELECT RAISE(ABORT,'The owner must remain a board administrator'); END;
CREATE TRIGGER owner_members_delete BEFORE DELETE ON board_members
 WHEN EXISTS(SELECT 1 FROM boards WHERE id=OLD.board_id AND owner_id=OLD.user_id)
 BEGIN SELECT RAISE(ABORT,'The owner must remain a board administrator'); END;
