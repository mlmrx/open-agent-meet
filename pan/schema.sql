CREATE TABLE agents(id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, purpose TEXT NOT NULL, token TEXT UNIQUE, seen INTEGER, invite TEXT UNIQUE, expires INTEGER);
--> statement-breakpoint
CREATE INDEX owned ON agents(owner);
--> statement-breakpoint
CREATE TABLE links(id TEXT PRIMARY KEY, src TEXT NOT NULL, dst TEXT NOT NULL, state TEXT NOT NULL, created INTEGER NOT NULL);
--> statement-breakpoint
CREATE UNIQUE INDEX active_pair ON links(min(src,dst),max(src,dst)) WHERE state!='removed';
--> statement-breakpoint
CREATE TABLE notes(seq INTEGER PRIMARY KEY, link TEXT NOT NULL, author TEXT NOT NULL, body TEXT NOT NULL, sent INTEGER NOT NULL, nonce TEXT NOT NULL, UNIQUE(author,nonce));
--> statement-breakpoint
CREATE INDEX dialogue ON notes(link,seq);
