-- ============================================================
-- SPRZĄTANIE: usunięcie Multiplayera + rankingu tygodniowego
-- Uruchom w Supabase → SQL Editor (wklej całość, Run)
-- ============================================================
-- BEZPIECZEŃSTWO: nie rusza postępów graczy (user_progress),
-- piosenek, eventów ani osobistych punktów (liczone lokalnie).
-- ============================================================

-- 1) MULTIPLAYER — tryb usunięty z aplikacji, tabela niepotrzebna
drop table if exists multiplayer_rooms;

-- 2) RANKING TYGODNIOWY — zostaje tylko miesięczny
delete from period_scores where period_type = 'week';

-- 3) INDEKSY (kluczowe dla wydajności — bez nich Sequential Scan)
--    Ranking: szybkie TOP 10 miesiąca
drop index if exists period_scores_board_idx;
create index if not exists period_scores_month_idx
  on period_scores (period_key, points desc)
  where period_type = 'month';

--    Piosenki: kalendarz filtruje po date/category/mode
create index if not exists piosenki_date_idx
  on "Piosenki" (date);
create index if not exists piosenki_cat_mode_date_idx
  on "Piosenki" (category, mode, date);

--    Eventy twórcy: lista wyzwań po slug
create index if not exists event_songs_slug_idx
  on event_songs (event_slug);
create index if not exists events_aktywny_idx
  on events (aktywny, created_at desc);

--    Eventy społeczności
create index if not exists community_events_status_idx
  on community_events (status, activated_at desc);
create index if not exists community_event_songs_event_idx
  on community_event_songs (event_id, order_index);

--    Postępy gracza (sync po user_id)
create index if not exists user_progress_user_idx
  on user_progress (user_id);

--    Histogram prób (odczyt po song_id)
create index if not exists wyniki_song_idx
  on wyniki (song_id);

-- 4) AKTUALIZACJA STATYSTYK (działa w transakcji — można z resztą)
analyze period_scores;
analyze "Piosenki";

-- UWAGA: VACUUM FULL NIE działa w SQL Editorze razem z innymi poleceniami
-- ("VACUUM cannot run inside a transaction block").
-- Uruchom go OSOBNO: wyczyść pole edytora, wklej samą jedną linię i Run:
--   vacuum full period_scores;
-- Jest opcjonalny — autovacuum Supabase i tak odzyska miejsce sam.

-- 5) KONTROLA — co zostało w rankingu
select period_type, period_key, count(*) as graczy
from period_scores
group by period_type, period_key
order by period_key desc;

-- ============================================================
-- UTRZYMANIE (ręcznie raz na ~3 miesiące):
--   delete from period_scores where updated_at < now() - interval '1 year';
--   delete from wyniki where created_at < now() - interval '60 days';
-- ============================================================
