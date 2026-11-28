CREATE TABLE IF NOT EXISTS learners (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions (hash TEXT PRIMARY KEY, learner_id TEXT NOT NULL REFERENCES learners(id), expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS memberships (learner_id TEXT NOT NULL, room_id TEXT NOT NULL, mission_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(learner_id, room_id));
CREATE TABLE IF NOT EXISTS progress (learner_id TEXT NOT NULL, mission_id TEXT NOT NULL, team_passed INTEGER NOT NULL DEFAULT 0, check_passed INTEGER NOT NULL DEFAULT 0, prediction INTEGER, attempts INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY(learner_id, mission_id));
CREATE TABLE IF NOT EXISTS personal_work (learner_id TEXT NOT NULL, mission_id TEXT NOT NULL, code TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(learner_id, mission_id));
