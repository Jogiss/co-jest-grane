-- ============================================================
-- PODPOWIEDZI — indeksy pod pobieranie puli (tytuł + wykonawca)
-- Uruchom w Supabase → SQL Editor
-- ============================================================
-- Aplikacja pobiera pulę podpowiedzi RAZ przy starcie (paginacja po 1000,
-- ORDER BY title) i filtruje ją w pamięci. Poniższe indeksy "covering"
-- sprawiają, że Postgres czyta tylko indeks (index-only scan) zamiast
-- skanować całą tabelę — mniej I/O, szybszy first paint sugestii.
-- ============================================================

CREATE INDEX IF NOT EXISTS song_sugg_pool_idx
  ON song_suggestions (title) INCLUDE (artist);

CREATE INDEX IF NOT EXISTS piosenki_pool_idx
  ON "Piosenki" (title) INCLUDE (artist, category);

CREATE INDEX IF NOT EXISTS daily_pool_pool_idx
  ON daily_challenges (date) INCLUDE (title, artist);

CREATE INDEX IF NOT EXISTS event_songs_pool_idx
  ON event_songs (event_slug) INCLUDE (title, artist);

CREATE INDEX IF NOT EXISTS community_songs_pool_idx
  ON community_event_songs (event_id, title) INCLUDE (artist);

ANALYZE song_suggestions;
ANALYZE "Piosenki";
ANALYZE daily_challenges;
ANALYZE event_songs;
ANALYZE community_event_songs;

-- ============================================================
-- RLS — upewnij się, że odczyt jest dozwolony (policy istnieją
-- z wcześniejszych skryptów; poniższe są idempotentne)
-- ============================================================
ALTER TABLE song_suggestions      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Piosenki"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_songs           ENABLE ROW LEVEL SECURITY;
ALTER TABLE community_event_songs ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_challenges      ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read song_suggestions"      ON song_suggestions;
DROP POLICY IF EXISTS "read piosenki"              ON "Piosenki";
DROP POLICY IF EXISTS "read event_songs"           ON event_songs;
DROP POLICY IF EXISTS "read community_event_songs" ON community_event_songs;
DROP POLICY IF EXISTS "read daily_challenges"      ON daily_challenges;

CREATE POLICY "read song_suggestions"      ON song_suggestions      FOR SELECT USING (true);
CREATE POLICY "read piosenki"              ON "Piosenki"            FOR SELECT USING (true);
CREATE POLICY "read event_songs"           ON event_songs           FOR SELECT USING (true);
CREATE POLICY "read community_event_songs" ON community_event_songs FOR SELECT USING (true);
CREATE POLICY "read daily_challenges"      ON daily_challenges      FOR SELECT USING (true);

-- UWAGA: kolumny z datą/audio NIE są pobierane do puli sugestii
-- (kod prosi tylko o title, artist; dla daily_challenges filtr date <= dzisiaj
-- dzieje się po stronie serwera, bez przesłania kolumny date).

-- ============================================================
-- OPCJONALNIE: jedna kolumna do sortowania po częstości (jeśli
-- kiedyś zechcesz, aby popularne utwory wypływały na górę).
-- Wymaga potem modyfikacji kodu — na razie NIE jest używane.
-- ============================================================
-- ALTER TABLE song_suggestions ADD COLUMN IF NOT EXISTS uses integer NOT NULL DEFAULT 0;
-- CREATE INDEX IF NOT EXISTS song_sugg_uses_idx ON song_suggestions (uses DESC, title);
