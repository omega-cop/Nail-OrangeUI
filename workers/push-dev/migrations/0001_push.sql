CREATE TABLE push_device (
  uid TEXT NOT NULL,
  device_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (uid, device_id)
);

CREATE INDEX push_device_expiry ON push_device(expires_at);
CREATE INDEX push_device_updated ON push_device(updated_at);

CREATE TABLE push_test_limit (
  uid TEXT PRIMARY KEY NOT NULL,
  last_sent INTEGER NOT NULL
);

CREATE INDEX push_test_limit_sent ON push_test_limit(last_sent);
