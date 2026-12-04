CREATE TABLE user_mfa (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 enrollment_id TEXT NOT NULL,
 secret_box TEXT NOT NULL,
 last_step INTEGER NOT NULL,
 recovery_hashes TEXT NOT NULL CHECK(json_valid(recovery_hashes))
);
