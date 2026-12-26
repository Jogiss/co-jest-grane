// ============================================================
// PULA PODPOWIEDZI — pobierana RAZ, filtrowana W PAMIĘCI (0 ms)
// ------------------------------------------------------------
// Cel: sugestie mają się pojawiać natychmiast podczas pisania i nie
// mogą wycinać wyników (np. artysta z 30 utworami musi pokazać wszystkie).
//
//  • Jedno pobranie przy inicjalizacji (preloadSongSuggestions), potem
//    filtrowanie lokalne — zero zapytań do Supabase przy każdym klawiszu.
//  • Pobieramy WYŁĄCZNIE pola potrzebne do wyszukiwania: tytuł + wykonawca.
//    NIE pobieramy: date, audio_url, youtube_url, preview_start, gatunek —
//    czyli niczego, co mogłoby zdradzić dzisiejszą odpowiedź.
//  • Paginacja po 1000 wierszy z deterministycznym porządkowaniem (bez
//    ORDER BY PostgREST może pominąć/duplikować wiersze między stronami).
//  • Cache w localStorage (6 h) → kolejne wejście na stronę = 0 zapytań.
// ============================================================

import { supabase } from '../lib/supabase';

export interface SongSuggestion {
  title: string;
  artist: string;
  albumCover?: string;
}

/** Wpis z pamiȇci: surowe dane + polskie znormalizowane pola do szybkiego szukania. */
interface PoolEntry {
  title: string;
  artist: string;
  nTitle: string;
  nArtist: string;
  nCombined: string;   // "tytuł wykonawca"
  nReverse: string;    // "wykonawca tytuł"
  titleWords: string[];
  artistWords: string[];
}

const PAGE_SIZE = 1000;
const LS_KEY = 'mm_song_pool_v2';
const LS_TTL = 6 * 60 * 60 * 1000; // 6 godzin
export const SUGGESTION_LIMIT = 30;

// --- normalizacja (wielkość liter + polskie znaki + interpunkcja) --------
const PL_MAP: Record<string, string> = {
  'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z',
};

export function normalizeSuggestionText(text: string): string {
  if (!text) return '';
  return String(text)
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => PL_MAP[ch] || ch)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')   // interpunkcja → spacja (zachowuje granice słów)
    .replace(/\s+/g, ' ')
    .trim();
}

const wordsOf = (normalized: string) => (normalized ? normalized.split(' ').filter(Boolean) : []);

function makeEntry(title: string, artist: string): PoolEntry {
  const nTitle = normalizeSuggestionText(title);
  const nArtist = normalizeSuggestionText(artist);
  return {
    title,
    artist,
    nTitle,
    nArtist,
    nCombined: nArtist ? `${nTitle} ${nArtist}` : nTitle,
    nReverse: nArtist ? `${nArtist} ${nTitle}` : nTitle,
    titleWords: wordsOf(nTitle),
    artistWords: wordsOf(nArtist),
  };
}

// --- ranking trafności ---------------------------------------------------
// 0 = pełna zgodność, 1 = początek tytułu/wykonawcy/całości,
// 2 = początek któregokolwiek słowa, 3 = gdziekolwiek w ciągu,
// 4 = wszystkie słowa zapytania obecne, 9 = brak trafienia.
function tierOf(q: string, e: PoolEntry): number {
  if (!q) return 9;
  if (e.nTitle === q || e.nArtist === q || e.nCombined === q || e.nReverse === q) return 0;
  if (
    e.nTitle.startsWith(q) || e.nArtist.startsWith(q) ||
    e.nCombined.startsWith(q) || e.nReverse.startsWith(q)
  ) return 1;
  if (e.titleWords.some((w) => w.startsWith(q)) || e.artistWords.some((w) => w.startsWith(q))) return 2;
  if (e.nCombined.includes(q) || e.nReverse.includes(q)) return 3;
  const qt = wordsOf(q);
  if (qt.length > 1 && qt.every((tk) => e.nCombined.includes(tk) || e.nReverse.includes(tk))) return 4;
  return 9;
}

/** Porządkuje dowolną listę propozycji wg trafności, potem alfabetycznie. */
export function rankSuggestions<T extends { title: string; artist?: string | null }>(
  query: string,
  items: T[],
  limit = SUGGESTION_LIMIT
): T[] {
  const q = normalizeSuggestionText(query);
  if (!q) return dedupeSuggestions(items).slice(0, limit);
  const scored: { item: T; tier: number }[] = [];
  for (const it of items) {
    const tier = tierOf(q, makeEntry(it.title || '', it.artist || ''));
    if (tier < 9) scored.push({ item: it, tier });
  }
  scored.sort((a, b) =>
    a.tier - b.tier ||
    String(a.item.title || '').localeCompare(String(b.item.title || ''), 'pl', { sensitivity: 'base' }) ||
    String(a.item.artist || '').localeCompare(String(b.item.artist || ''), 'pl', { sensitivity: 'base' })
  );
  return dedupeSuggestions(scored.map((s) => s.item)).slice(0, limit);
}

function dedupeSuggestions<T extends { title: string; artist?: string | null }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    const key = `${String(it.title || '').toLowerCase()}|${String(it.artist || '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(it);
  }
  return out;
}

// --- ładowanie puli -----------------------------------------------------
let pool: PoolEntry[] | null = null;
let loadingPromise: Promise<PoolEntry[]> | null = null;

const EXCLUDED_PIOSENKI_CATS = ['bajki', 'bajka', 'cartoons', 'filmy', 'movies', 'gry', 'gra', 'games', 'game'];

/** Pobiera wszystkie strony zapytania (PostgREST domyślnie zwraca maks. 1000 wierszy). */
async function fetchAllPages(
  run: (from: number, to: number) => PromiseLike<{ data: any[] | null }>,
  maxPages = 30
): Promise<any[]> {
  const out: any[] = [];
  for (let page = 0; page < maxPages; page++) {
    const from = page * PAGE_SIZE;
    const { data } = await run(from, from + PAGE_SIZE - 1);
    if (!data || data.length === 0) break;
    out.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return out;
}

function readCache(): PoolEntry[] | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    if (Date.now() - (parsed.t || 0) > LS_TTL) return null;
    if (!Array.isArray(parsed.p) || parsed.p.length === 0) return null;
    return parsed.p.map((pair: string[]) => makeEntry(pair[0] || '', pair[1] || ''));
  } catch { return null; }
}

function writeCache(entries: PoolEntry[]) {
  try {
    // trzymamy tylko pary [tytuł, wykonawca] — tanio i bez danych wrażliwych
    const compact = entries.map((e) => [e.title, e.artist]);
    localStorage.setItem(LS_KEY, JSON.stringify({ t: Date.now(), p: compact }));
  } catch { /* brak miejsca / tryb prywatny — działamy na cache'u w pamięci */ }
}

async function fetchPool(): Promise<PoolEntry[]> {
  const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().split('T')[0];
  const existing = new Set<string>();
  const out: PoolEntry[] = [];

  const add = (rows: { title?: string; artist?: string | null }[]) => {
    for (const r of rows) {
      const title = (r.title || '').trim();
      const artist = (r.artist || '').trim();
      if (!title) continue;
      const key = `${title.toLowerCase()}|${artist.toLowerCase()}`;
      if (existing.has(key)) continue;
      existing.add(key);
      out.push(makeEntry(title, artist));
    }
  };

  const [suggestions, piosenki, daily, eventSongs, communityIds] = await Promise.all([
    // 1) główna tabela podpowiedzi
    fetchAllPages((from, to) =>
      supabase.from('song_suggestions').select('title, artist').order('title', { ascending: true }).range(from, to)
    ),
    // 2) piosenki z gry — kategoria tylko do odfiltrowania bajek/gier (nie jest zapisywana)
    fetchAllPages((from, to) =>
      supabase.from('Piosenki').select('title, artist, category').order('title', { ascending: true }).range(from, to)
    ),
    // 3) codzienna gra — TYLKO do dziś (przyszłe „na zapas" nie wyciekają); kolumna date nie jest pobierana.
    //    Kategorie gry/bajki są pominięte: ich podpowiedzi to ręcznie uzupełniane game_suggestions / bajki_suggestions.
    fetchAllPages((from, to) =>
      supabase.from('daily_challenges').select('title, artist').lte('date', today).not('category', 'in', '(gry,bajki)').order('title', { ascending: true }).range(from, to)
    ),
    // 4) utwory z eventów twórcy
    fetchAllPages((from, to) =>
      supabase.from('event_songs').select('title, artist').order('title', { ascending: true }).range(from, to)
    ),
    // 5) utwory z aktywnych eventów społeczności (najpierw lekkie id)
    supabase.from('community_events').select('id').eq('status', 'active').limit(1000).then((r) => r),
  ]);

  add(suggestions);

  add(piosenki.filter((p: any) => !EXCLUDED_PIOSENKI_CATS.includes(String(p.category || '').trim().toLowerCase())));

  add(daily);
  add(eventSongs);

  const ids: string[] = ((communityIds.data as any[]) || []).map((e) => e.id);
  if (ids.length > 0) {
    const communitySongs = await fetchAllPages((from, to) =>
      supabase.from('community_event_songs').select('title, artist').in('event_id', ids).order('title', { ascending: true }).range(from, to)
    );
    add(communitySongs);
  }

  return out;
}

export async function loadSongPool(force = false): Promise<PoolEntry[]> {
  if (pool && !force) return pool;
  if (loadingPromise) return loadingPromise;

  // cache w pamięci → najpierw localStorage (zero zapytań)
  if (!force && typeof window !== 'undefined') {
    const cached = readCache();
    if (cached) { pool = cached; return cached; }
  }

  loadingPromise = (async () => {
    try {
      const entries = await fetchPool();
      pool = entries;
      if (typeof window !== 'undefined') writeCache(entries);
      return entries;
    } catch {
      pool = pool || [];
      return pool;
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

/** Wyszukiwanie w pamięci — natychmiastowe, bez zapytań do bazy. */
export async function searchSongSuggestions(query: string, limit = SUGGESTION_LIMIT): Promise<SongSuggestion[]> {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const entries = await loadSongPool();
  const nq = normalizeSuggestionText(q);
  if (!nq) return [];

  const hits: { entry: PoolEntry; tier: number }[] = [];
  for (const entry of entries) {
    const tier = tierOf(nq, entry);
    if (tier < 9) hits.push({ entry, tier });
  }

  hits.sort((a, b) =>
    a.tier - b.tier ||
    a.entry.nTitle.localeCompare(b.entry.nTitle, 'pl', { sensitivity: 'base' }) ||
    a.entry.nArtist.localeCompare(b.entry.nArtist, 'pl', { sensitivity: 'base' })
  );

  return hits.slice(0, limit).map((h) => ({ title: h.entry.title, artist: h.entry.artist }));
}

/** Rozgrzewa pulę przy starcie gry (wywoływane z GameApp). */
export function preloadSongSuggestions(): void {
  if (typeof window === 'undefined') return;
  void loadSongPool();
}
