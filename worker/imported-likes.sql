-- Likes the announcement posts already had, read on 2026-12-22. Safe to re-run: it sets, never adds.
--   npx wrangler d1 execute blog-reactions --remote --file imported-likes.sql
-- Columns: slug, X + LinkedIn. LinkedIn counts are still to be added.
INSERT INTO posts (slug, imported) VALUES
  ('roadmap-first-8-months', 834 + 0),   -- x.com/shreyas_chavhan/status/1776934133815496994
  ('year-in-bug-bounties', 510 + 0),     -- x.com/shreyas_chavhan/status/1811262020769193987
  ('study-methodology', 343 + 0),        -- x.com/shreyas_chavhan/status/1784412741949907135
  ('4m-methodology', 231 + 0),           -- x.com/shreyas_chavhan/status/1859104761213051073
  ('top-hacker-interviews', 0),          -- X announcement (3 Jul 2025) not read yet
  ('a-bug-in-100-hours', 0),
  ('bit-shifting-blind-sqli', 0),
  ('bug-bounty-notes', 0),
  ('h1-report-notes-shared', 0),
  ('h1-report-notes', 402 + 0),          -- x.com/shreyas_chavhan/status/1773943354612744330
  ('still-not-finding-bugs', 0)
ON CONFLICT (slug) DO UPDATE SET imported = excluded.imported;
