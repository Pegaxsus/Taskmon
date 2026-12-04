ALTER TABLE boards ADD COLUMN icon TEXT NOT NULL DEFAULT 'board';
ALTER TABLE boards ADD COLUMN color TEXT NOT NULL DEFAULT 'blue';
CREATE TABLE user_preferences (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 theme TEXT NOT NULL DEFAULT 'dark' CHECK(theme IN ('dark','light'))
);
CREATE TABLE user_board_order (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 board_id TEXT NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
 position INTEGER NOT NULL,
 PRIMARY KEY(user_id,board_id), UNIQUE(user_id,position)
);
