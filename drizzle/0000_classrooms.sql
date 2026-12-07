CREATE TABLE classroom_rooms (
  code TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX classroom_rooms_owner ON classroom_rooms(owner_id);
--> statement-breakpoint
CREATE TABLE classroom_members (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES classroom_rooms(code),
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  data TEXT NOT NULL,
  revision INTEGER NOT NULL DEFAULT 0,
  UNIQUE(room_code, name)
);
--> statement-breakpoint
CREATE INDEX classroom_members_room ON classroom_members(room_code);
