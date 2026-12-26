-- ============================================================
-- CODZIENNA GRA — tabela wyzwań (z archiwum po dniach)
-- Uruchom w Supabase → SQL Editor
-- ============================================================

CREATE TABLE IF NOT EXISTS daily_challenges (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  date          date   NOT NULL,                 -- dzień wyzwania, np. 2026-12-03
  category      text   NOT NULL,                 -- id kategorii z gry (patrz niżej)
  title         text   NOT NULL,
  artist        text   DEFAULT '',
  youtube_url   text   NOT NULL,
  preview_start integer NOT NULL DEFAULT 0,      -- od której sekundy leci fragment
  created_at    timestamptz NOT NULL DEFAULT now(),
  -- jedno wyzwanie na dzień+kategorię → edycja nadpisuje (upsert)
  UNIQUE (date, category)
);

-- Dostępne kategorie (muszą się zgadzać z grą; kolumna category to zwykły tekst,
-- więc nowe kategorie NIE wymagają zmian w bazie):
--   hiphop-rap, disco-polo, klasyki-pop, vixa*       (Polskie)
--   world-song, rockowe-klasyki, lata-90, k-pop*     (Zagraniczne; rockowe-klasyki = "Rock/Alternative" w grze)
--   gry*, bajki*, inne*                              (Pozostałe)
--   * = chip widać tylko w dniach, w których dodano wpis
--   Tytuł + wykonawca wymagane wszędzie, poza gry i bajki (tam sama nazwa;
--   podpowiedzi z game_suggestions / bajki_suggestions).

-- RLS: każdy może czytać, wpisywać może... w praktyce panel administratora
-- jest schowany w interfejsie (tylko Twoje konto widzi formularz).
-- W razie chęci zaostrzenia: usuń INSERT policy i zarządzaj z Dashboardu.
ALTER TABLE daily_challenges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "read daily_challenges"  ON daily_challenges;
DROP POLICY IF EXISTS "write daily_challenges" ON daily_challenges;

CREATE POLICY "read daily_challenges"  ON daily_challenges FOR SELECT USING (true);
CREATE POLICY "write daily_challenges" ON daily_challenges FOR INSERT WITH CHECK (true);

-- brak UPDATE/DELETE policy = modyfikacji dokonasz z Dashboardu (bezpieczniej
-- dla archiwum), a z poziomu gry zapisy idą przez INSERT ... ON CONFLICT
-- (wymagana też policy UPDATE — dodaj jeśli wolisz edycję z gry):
DROP POLICY IF EXISTS "update daily_challenges" ON daily_challenges;
CREATE POLICY "update daily_challenges" ON daily_challenges FOR UPDATE USING (true) WITH CHECK (true);

-- Indeks: szybkie pobieranie wyzwań wg daty
CREATE INDEX IF NOT EXISTS daily_challenges_date_idx ON daily_challenges (date DESC, category);

-- Przykładowe wyzwanie testowe (1 grudnia, Hip Hop/Rap):
-- INSERT INTO daily_challenges (date, category, title, artist, youtube_url, preview_start)
-- VALUES ('2026-12-01', 'hiphop-rap', 'Testowa piosenka', 'Testowy wykonawca',
--         'https://www.youtube.com/watch?v=XXXXXXXXXXX', 30)
-- ON CONFLICT (date, category) DO NOTHING;

-- PODGLĄD: co masz wpisane
-- SELECT date, category, title, artist FROM daily_challenges ORDER BY date DESC, category;

-- CZYSZCZENIE ARCHIWUM (opcjonalnie, po roku):
-- DELETE FROM daily_challenges WHERE date < (CURRENT_DATE - INTERVAL '1 year');
