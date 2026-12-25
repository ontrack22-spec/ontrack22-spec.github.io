CREATE TABLE IF NOT EXISTS subscriptions (
 id TEXT PRIMARY KEY, endpoint TEXT UNIQUE NOT NULL, p256dh TEXT NOT NULL, auth TEXT NOT NULL,
 due_at INTEGER, next_attempt INTEGER, attempts INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, last_test INTEGER
);
CREATE INDEX IF NOT EXISTS subscriptions_next ON subscriptions(next_attempt) WHERE next_attempt IS NOT NULL;
