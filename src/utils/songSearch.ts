// ============================================================
// WYSZUKIWANIE PODPOWIEDZI — lokalnie natychmiast, zdalnie doklejane
// ------------------------------------------------------------
// Poprzednio: debounce 700 ms + czekanie na odpowiedź Edge Function
// (Spotify) ZANIM cokolwiek wyświetlono → ~1 s opóźnienia.
// Teraz: pula z pamięci (songSuggestions) oddajemy od razu (0 ms),
// a wyniki Spotify dołączamy drugą transmisją, gdy już przyjdą.
// ============================================================

import { searchSpotify, isSpotifyLimited, type SpotifySuggestion } from './spotify';
import {
  searchSongSuggestions as searchLocalPool,
  rankSuggestions,
  preloadSongSuggestions,
  SUGGESTION_LIMIT,
} from './songSuggestions';

export type SongSuggestion = SpotifySuggestion;

let remoteTimer: ReturnType<typeof setTimeout> | null = null;
let currentQuery = '';
let lastLocal: SongSuggestion[] = [];
let lastLocalFor = '';

/** Łączy listy bez duplikatów (pierwszeństwo dla tej podanej jako pierwsza). */
function mergeUnique<T extends { title: string; artist?: string | null }>(primary: T[], secondary: T[], limit: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const item of [...primary, ...secondary]) {
    const key = `${String(item.title || '').toLowerCase()}|${String(item.artist || '').toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Wyszukuje podpowiedzi dla bieżącego tekstu.
 * Callback może zostać wywołany DWUKROTNIE: raz lokalnie (natychmiast),
 * raz ponownie z dołączonymi wynikami Spotify — stąd bezpieczne nadpisanie listy.
 */
export function searchSongsDebounced(
  query: string,
  callback: (results: SongSuggestion[]) => void,
  limit = SUGGESTION_LIMIT
): void {
  const q = (query || '').trim();
  currentQuery = q;

  if (remoteTimer) { clearTimeout(remoteTimer); remoteTimer = null; }

  if (q.length < 2) {
    lastLocal = [];
    lastLocalFor = '';
    callback([]);
    return;
  }

  // 1) LOCAL FIRST — filtrowanie w pamięci, bez debounce'u i bez sieci
  void searchLocalPool(q, limit).then((local) => {
    if (currentQuery !== q) return; // gracz już zdążył zmienić tekst
    lastLocal = local;
    lastLocalFor = q;
    callback(local);
  }).catch(() => {});

  // 2) Spotify — opcjonalne rozszerzenie puli, doklejane po pobraniu.
  //    Małe opóźnienie, żeby nie wysyłać zapytania przy każdym klawiszu.
  remoteTimer = setTimeout(() => {
    if (currentQuery !== q || isSpotifyLimited()) return;
    void searchSpotify(q).then((sp) => {
      if (currentQuery !== q || sp.length === 0) return;
      const localForSameQuery = lastLocalFor === q ? lastLocal : [];
      // najpierw nasza baza (to z niej są prawdziwe odpowiedzi gry), potem Spotify
      callback(mergeUnique(localForSameQuery, sp, limit));
    }).catch(() => {});
  }, 260);
}

/** Wersja zwracająca samą listę (bez strumieniowania) — zachowana dla kompatybilności. */
export async function searchSongsFlat(query: string, limit = SUGGESTION_LIMIT): Promise<SongSuggestion[]> {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const local = await searchLocalPool(q, limit);
  let spotify: SongSuggestion[] = [];
  if (!isSpotifyLimited()) {
    try { spotify = await searchSpotify(q); } catch { spotify = []; }
  }
  return mergeUnique(local, spotify, limit);
}

export { rankSuggestions, preloadSongSuggestions };
