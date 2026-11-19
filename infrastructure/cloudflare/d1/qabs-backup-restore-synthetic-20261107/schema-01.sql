CREATE TABLE synthetic_child(id TEXT PRIMARY KEY, parent_id TEXT NOT NULL REFERENCES synthetic_parent(id));

CREATE TABLE synthetic_parent(id TEXT PRIMARY KEY, label TEXT NOT NULL);