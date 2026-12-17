CREATE TABLE booking_push_preferences (
  uid TEXT NOT NULL,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('BOOKING_CREATED','BOOKING_REMINDER_24H','BOOKING_REMINDER_2H')),
  enabled_at INTEGER NOT NULL,
  PRIMARY KEY(uid, device_id, kind)
);

CREATE TABLE booking_push_job (
  uid TEXT NOT NULL,
  booking TEXT NOT NULL,
  device_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  due INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  next_attempt INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'pending',
  lease TEXT,
  PRIMARY KEY(uid, booking, device_id, kind)
);
CREATE INDEX booking_push_ready ON booking_push_job(state, next_attempt, expires);
CREATE INDEX booking_push_expiry ON booking_push_job(expires);

CREATE TABLE booking_push_scan (
  uid TEXT PRIMARY KEY,
  checked_at INTEGER NOT NULL
);
