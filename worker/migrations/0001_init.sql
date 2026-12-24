-- imported: likes the announcement posts already had on X and LinkedIn
CREATE TABLE posts (slug TEXT PRIMARY KEY, views INTEGER NOT NULL DEFAULT 0, imported INTEGER NOT NULL DEFAULT 0) WITHOUT ROWID;
CREATE TABLE likes (slug TEXT NOT NULL, visitor TEXT NOT NULL, PRIMARY KEY (slug, visitor)) WITHOUT ROWID;
