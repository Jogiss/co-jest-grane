// ============================================================
// CODZIENNA GRA — grupy i kategorie
// ------------------------------------------------------------
// Tu definiujesz wszystkie kategorie widoczne nad grą.
// Później, gdy ustalimy skąd biorą się piosenki (linki z YouTube),
// wystarczy dopisać źródło przy konkretnej kategorii.
// ============================================================

export interface DailySubcategory {
  id: string;
  label: string;
  /** Krótki dopisek pod nazwą (opcjonalnie). */
  hint?: string;
  emoji: string;
}

export interface DailyGroup {
  id: 'polskie' | 'zagraniczne';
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
    ],
  },
  {
    id: 'zagraniczne',
    label: 'Zagraniczne',
    emoji: '🌍',
    subs: [
      { id: 'world-song', label: 'Cały świat', emoji: '🌐' },
      { id: 'rockowe-klasyki', label: 'Rockowe klasyki', emoji: '🎸' },
      { id: 'lata-90', label: 'Lata 90', emoji: '📼' },
    ],
  },
];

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
