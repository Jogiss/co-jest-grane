// ============================================================
// CODZIENNA GRA — grupy i kategorie
// ------------------------------------------------------------
// Tu definiujesz wszystkie kategorie widoczne nad grą.
// Później, gdy ustalimy skąd biorą się piosenki (linki z YouTube),
// wystarczy dopisać źródło przy konkretnej kategorii.
// ============================================================

/** Jak silnik gry traktuje daną kategorię (rodzaj odpowiedzi i podpowiedzi). */
// 'muzyka' = zwykła kategoria muzyczna (gracz zgaduje tytuł I wykonawcę). Silnik gry ma
// kategorię 'Inne' na sztywno jako "sama nazwa", więc 'Inne' z codziennej gry mapujemy tutaj.
export type DailyEngineCategory = 'polskie' | 'zagraniczne' | 'gry' | 'bajki' | 'muzyka';

export interface DailySubcategory {
  id: string;
  label: string;
  /** Krótki dopisek pod nazwą (opcjonalnie). */
  hint?: string;
  emoji: string;
  /**
   * true = kategoria dodatkowa: chip pokazuje się w danym dniu TYLKO wtedy,
   * gdy admin dodał do niej wyzwanie na ten dzień.
   */
  optional?: boolean;
  /** true = gracz zgaduje samą nazwę (bez wykonawcy) — gry, bajki. */
  titleOnly?: boolean;
  /** Rodzaj kategorii dla silnika gry (domyślnie wg grupy). */
  engine?: DailyEngineCategory;
}

export interface DailyGroup {
  id: 'polskie' | 'zagraniczne' | 'dodatkowe';
  label: string;
  emoji: string;
  subs: DailySubcategory[];
}

export const DAILY_GROUPS: DailyGroup[] = [
  {
    id: 'polskie',
    label: 'Polskie',
    emoji: '🇵🇱',
    subs: [
      { id: 'hiphop-rap', label: 'Hip Hop/Rap', emoji: '🎤' },
      { id: 'disco-polo', label: 'Disco Polo', emoji: '💃' },
      { id: 'klasyki-pop', label: 'Klasyki/Pop', emoji: '🎶' },
      { id: 'vixa', label: 'Vixa', emoji: '🔥', optional: true },
    ],
  },
  {
    id: 'zagraniczne',
    label: 'Zagraniczne',
    emoji: '🌍',
    subs: [
      { id: 'world-song', label: 'Cały świat', emoji: '🌐' },
      { id: 'rockowe-klasyki', label: 'Rock/Alternative', emoji: '🎸' }, // id zostaje: tak jest zapisane w bazie
      { id: 'lata-90', label: 'Lata 90', emoji: '📼' },
      { id: 'k-pop', label: 'K-POP', emoji: '💖', optional: true },
    ],
  },
  {
    id: 'dodatkowe',
    label: 'Pozostałe',
    emoji: '✨',
    subs: [
      // pokazują się w danym dniu tylko gdy dodasz do nich wyzwanie w panelu admina
      { id: 'gry', label: 'Gry', emoji: '🎮', optional: true, titleOnly: true, engine: 'gry' },
      { id: 'bajki', label: 'Bajki', emoji: '🏰', optional: true, titleOnly: true, engine: 'bajki' },
      { id: 'inne', label: 'Inne', emoji: '🌟', optional: true, engine: 'muzyka' },
    ],
  },
];

/** Czy w tej kategorii gracz zgaduje tylko nazwę (gry, bajki). */
export function isTitleOnlyDailyCategory(id: string): boolean {
  return !!findDailyCategory(id)?.sub.titleOnly;
}

/** Rodzaj kategorii dla silnika gry (od niego zależą podpowiedzi i sprawdzanie odpowiedzi). */
export function dailyEngineCategory(id: string): DailyEngineCategory {
  const found = findDailyCategory(id);
  if (!found) return 'polskie';
  if (found.sub.engine) return found.sub.engine;
  return found.group.id === 'zagraniczne' ? 'zagraniczne' : 'polskie';
}

export const DEFAULT_DAILY_CATEGORY = DAILY_GROUPS[0].subs[0].id;

/** Wiersz z Supabase: daily_challenges */
export interface DailyChallenge {
  id: number;
  date: string;           // 'YYYY-MM-DD'
  category: string;       // id podkategorii, np. 'hiphop-rap'
  title: string;
  artist: string;
  youtube_url: string;
  preview_start: number;
  created_at?: string;
}

export function findDailyCategory(id: string) {
  for (const g of DAILY_GROUPS) {
    const sub = g.subs.find(s => s.id === id);
    if (sub) return { group: g, sub };
  }
  return null;
}
