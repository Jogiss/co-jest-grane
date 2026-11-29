// ============================================================
// LEKKI RANKING MIESIĘCZNY
// ------------------------------------------------------------
// Dlaczego to NIE zaleje Supabase (w przeciwieństwie do game_results):
//  • 1 WIERSZ na gracza na MIESIĄC (upsert = nadpisanie, nie dopisywanie)
//    → 1000 graczy = ~1000 wierszy/miesiąc, a nie setki tysięcy
//  • zapis maks. raz na 60 s i tylko gdy punkty faktycznie się zmieniły
//  • odczyt = TOP 10 (limit 10 wierszy) + jeden lekki COUNT na moją pozycję
//  • ranking tygodniowy został USUNIĘTY (mniej zapisów, mniej danych)
// Punkty liczone są LOKALNIE z completedDays — baza to tylko "tablica wyników".
// ============================================================

import { supabase } from '../lib/supabase';

const BASE_POINTS = [100, 80, 60, 40, 20, 10];

/** Zachowane dla zgodności typów — obsługujemy wyłącznie miesiąc. */
export type PeriodType = 'month';

export interface TopEntry {
  user_id: string;
  nickname: string;
  points: number;
  games: number;
}

/** Klucz miesiąca, np. '2026-06'. */
export function getMonthKey(d: Date = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Ładna etykieta miesiąca do UI, np. "czerwiec 2026". */
export function getPeriodLabel(d: Date = new Date()): string {
  return d.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });
}

interface DayLike {
  status?: string;
  attempt?: number;
  partialPoints?: number;
  ts?: number;
}

/** Zapisuje odebraną nagrodę dzienną, żeby liczyła się do rankingu. */
export function recordDailyReward(dateISO: string, points: number): void {
  try {
    const raw = JSON.parse(localStorage.getItem('mm_daily_rewards') || '[]');
    const list: { date: string; points: number }[] = Array.isArray(raw) ? raw : [];
    if (list.some(r => r.date === dateISO)) return; // 1 nagroda dziennie
    list.push({ date: dateISO, points });
    // trzymamy tylko ostatnie 70 dni — localStorage się nie rozdmucha
    const cutoff = new Date(Date.now() - 70 * 86400000).toISOString().split('T')[0];
    localStorage.setItem('mm_daily_rewards', JSON.stringify(list.filter(r => r.date >= cutoff)));
  } catch {}
}

function readDailyRewards(): { date: string; points: number }[] {
  try {
    const raw = JSON.parse(localStorage.getItem('mm_daily_rewards') || '[]');
    return Array.isArray(raw) ? raw : [];
  } catch { return []; }
}

/** Punkty w DOWOLNYM miesiącu (bieżącym lub archiwalnym) — liczone lokalnie. */
export function computePeriodPointsFor(
  monthKey: string,
  completedDays: Record<string, DayLike>
): { points: number; games: number } {
  let points = 0, games = 0;

  // Nagrody dzienne (+25, +125 co 7 dni) też liczą się do rankingu
  for (const r of readDailyRewards()) {
    const when = new Date(`${r.date}T12:00:00`);
    if (isNaN(when.getTime())) continue;
    if (getMonthKey(when) === monthKey) points += r.points || 0;
  }

  for (const [key, v] of Object.entries(completedDays || {})) {
    if (!v || (v.status !== 'won' && v.status !== 'lost')) continue;

    // Kiedy zagrane: ts (nowe wpisy) → fallback: data z klucza dziennego
    let when: Date | null = null;
    if (typeof v.ts === 'number' && v.ts > 0) when = new Date(v.ts);
    else {
      const m = key.match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (m) when = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
    }
    if (!when || isNaN(when.getTime())) continue;
    if (getMonthKey(when) !== monthKey) continue;

    let pts = v.partialPoints || 0;
    if (v.status === 'won') {
      const idx = Math.min(Math.max(v.attempt || 1, 1), 6) - 1;
      pts += BASE_POINTS[idx];
    }
    points += pts;
    games += 1;
  }

  return { points, games };
}

/** Punkty w bieżącym miesiącu. */
export function computeLocalPeriodPoints(completedDays: Record<string, DayLike>) {
  const key = getMonthKey();
  return { month: computePeriodPointsFor(key, completedDays), key };
}

// --- ARCHIWUM: przeglądanie zakończonych miesięcy -----------------------

export interface PeriodOption { key: string; label: string; current: boolean; }

/** Lista miesięcy do wyboru: bieżący + `count` poprzednich. */
export function getPastPeriods(count = 6): PeriodOption[] {
  const now = new Date();
  const out: PeriodOption[] = [];
  for (let i = 0; i <= count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push({ key: getMonthKey(d), label: getPeriodLabel(d), current: i === 0 });
  }
  return out;
}

// --- throttling zapisu -------------------------------------------------
let lastSyncAt = 0;
let lastHash = '';
const MIN_SYNC_INTERVAL = 60_000; // maks. 1 zapis na minutę

/** Upsert 1 wiersza (bieżący miesiąc). Cichy no-op gdy nic się nie zmieniło. */
export async function syncPeriodScores(
  userId: string,
  nickname: string,
  completedDays: Record<string, DayLike>,
  force = false
): Promise<void> {
  const nick = (nickname || '').trim();
  if (!userId || nick.length < 2) return;

  const key = getMonthKey();
  const month = computePeriodPointsFor(key, completedDays);
  if (month.points <= 0) return;

  const hash = `${userId}|${key}:${month.points}|${nick}`;
  if (hash === lastHash) return;
  const now = Date.now();
  if (!force && now - lastSyncAt < MIN_SYNC_INTERVAL) return;

  lastSyncAt = now;
  lastHash = hash;

  try {
    await supabase.from('period_scores').upsert([{
      user_id: userId,
      nickname: nick.slice(0, 15),
      period_type: 'month',
      period_key: key,
      points: month.points,
      games: month.games,
      updated_at: new Date().toISOString(),
    }], { onConflict: 'user_id,period_type,period_key' });
  } catch {
    lastHash = ''; // pozwól spróbować ponownie
  }
}

/** TOP N miesiąca — domyślnie bieżący. */
export async function fetchTopScores(limit = 10, monthKey?: string): Promise<TopEntry[]> {
  const key = monthKey ?? getMonthKey();
  try {
    const { data } = await supabase
      .from('period_scores')
      .select('user_id, nickname, points, games')
      .eq('period_type', 'month')
      .eq('period_key', key)
      .order('points', { ascending: false })
      .limit(limit);
    return (data as TopEntry[]) || [];
  } catch { return []; }
}

/** Moja pozycja — sam COUNT (head: true), więc transfer ~zerowy. */
export async function fetchMyRank(myPoints: number, monthKey?: string): Promise<number | null> {
  if (myPoints <= 0) return null;
  const key = monthKey ?? getMonthKey();
  try {
    const { count } = await supabase
      .from('period_scores')
      .select('*', { count: 'exact', head: true })
      .eq('period_type', 'month')
      .eq('period_key', key)
      .gt('points', myPoints);
    return (count || 0) + 1;
  } catch { return null; }
}
