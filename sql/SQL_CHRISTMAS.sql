-- ============================================================
-- ŚWIĄTECZNA EDYCJA — kalendarz adwentowy + quizy
-- Uruchom w Supabase → SQL Editor
-- ============================================================

-- 1) USTAWIENIA NAKŁADKI (1 wiersz = pełna kontrola)
create table if not exists christmas_mode (
  id            bigint generated always as identity primary key,
  aktywny       boolean not null default false,
  title         text    not null default 'Świąteczna Edycja',
  subtitle      text    not null default 'Codziennie nowe okienko z muzyczną niespodzianką!',
  event_slug    text,              -- slug eventu z event_songs (piosenki do okienek)
  allow_preview boolean not null default false,  -- true = wszystkie okienka otwarte (testy)
  created_at    timestamptz not null default now()
);

-- 2) OKIENKA 1–24 (każde wskazuje piosenkę z event_songs)
create table if not exists christmas_doors (
  id         bigint generated always as identity primary key,
  day        integer not null check (day between 1 and 24),
  event_slug text,                -- puste = użyj event_slug z christmas_mode
  song_id    text    not null,    -- id wiersza z event_songs
  label      text,
  unique (day)
);

-- 3) QUIZY Z YOUTUBE
create table if not exists christmas_quizzes (
  id            bigint generated always as identity primary key,
  title         text    not null,
  description   text,
  youtube_url   text    not null,
  thumbnail_url text,
  emoji         text default '🎬',
  order_index   integer default 0,
  aktywny       boolean not null default true,
  created_at    timestamptz not null default now()
);

-- 4) RLS — tylko odczyt dla graczy
alter table christmas_mode    enable row level security;
alter table christmas_doors   enable row level security;
alter table christmas_quizzes enable row level security;

drop policy if exists "read christmas_mode"    on christmas_mode;
drop policy if exists "read christmas_doors"   on christmas_doors;
drop policy if exists "read christmas_quizzes" on christmas_quizzes;

create policy "read christmas_mode"    on christmas_mode    for select using (true);
create policy "read christmas_doors"   on christmas_doors   for select using (true);
create policy "read christmas_quizzes" on christmas_quizzes for select using (true);

-- 5) INDEKSY
create index if not exists christmas_mode_aktywny_idx on christmas_mode (aktywny);
create index if not exists christmas_doors_day_idx    on christmas_doors (day);
create index if not exists christmas_quizzes_idx      on christmas_quizzes (aktywny, order_index);

-- 6) STARTOWY WIERSZ USTAWIEŃ (wyłączony!)
insert into christmas_mode (aktywny, title, subtitle, event_slug, allow_preview)
select false, 'Świąteczna Edycja', 'Codziennie nowe okienko z muzyczną niespodzianką!', null, false
where not exists (select 1 from christmas_mode);

-- ============================================================
-- OBSŁUGA
-- ============================================================
-- WŁĄCZ nakładkę (1 grudnia):
--   update christmas_mode set aktywny = true;
--
-- WYŁĄCZ:
--   update christmas_mode set aktywny = false;
--
-- TRYB TESTOWY (wszystkie okienka otwarte, do sprawdzenia przed grudniem):
--   update christmas_mode set allow_preview = true;
--   update christmas_mode set allow_preview = false;   -- przed startem wyłącz!
--
-- USTAW event z piosenkami (slug z tabeli events / event_songs):
--   update christmas_mode set event_slug = 'adwent-2026';
--
-- PODEJRZYJ id piosenek danego eventu (potrzebne do okienek):
--   select id, title, artist, date from event_songs
--   where event_slug = 'adwent-2026' order by date;
--
-- DODAJ okienko (song_id bierzesz z zapytania wyżej):
--   insert into christmas_doors (day, song_id) values (1, '123');
--
-- SZYBKIE podpięcie 24 piosenek po kolei (wg daty):
--   insert into christmas_doors (day, song_id)
--   select row_number() over (order by date, id), id::text
--   from event_songs where event_slug = 'adwent-2026'
--   order by date, id limit 24
--   on conflict (day) do update set song_id = excluded.song_id;
--
-- DODAJ quiz:
--   insert into christmas_quizzes (title, description, youtube_url, thumbnail_url, order_index)
--   values ('Świąteczny quiz muzyczny', 'Zgadniesz 10 kolęd?',
--           'https://www.youtube.com/watch?v=XXXX',
--           'https://img.youtube.com/vi/XXXX/mqdefault.jpg', 1);
-- (miniaturka automatycznie: https://img.youtube.com/vi/ID_FILMU/mqdefault.jpg)
-- ============================================================
