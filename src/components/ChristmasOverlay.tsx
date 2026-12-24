'use client';

// ============================================================
// ŚWIĄTECZNA NAKŁADKA — Kalendarz adwentowy + Quizy
// Sterowana z Supabase (tabela christmas_mode) — włączasz/wyłączasz
// jednym przełącznikiem w Dashboardzie, bez wdrażania kodu.
// ============================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Lock, CheckCircle, Play, Gift, Sparkles, ArrowLeft, Film, Search } from 'lucide-react';
import type { CompletedDay } from '../types/game';

export interface ChristmasQuiz {
  id: number;
  title: string;
  description?: string | null;
  youtube_url: string;
  thumbnail_url?: string | null;
  emoji?: string | null;
  order_index?: number | null;
  category?: string | null;
}

export interface ChristmasQuizTab {
  id: number;
  name: string;
  emoji?: string | null;
  playlist_url?: string | null;
  order_index?: number | null;
}

/** Wyciąga ID filmu z linku YouTube (watch?v=, youtu.be, embed). */
export function extractYtId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

/** Wyciąga ID playlisty z linku YouTube. */
export function extractYtPlaylistId(url: string): string | null {
  const m = url.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  return m ? m[1] : null;
}

export interface ChristmasDoor {
  id: number;
  day: number;
  label?: string | null;
  // WARIANT A (zalecany): wszystko wpisujesz wprost w christmas_doors
  title?: string | null;
  artist?: string | null;
  audio_url?: string | null;
  youtube_url?: string | null;
  preview_start?: number | null;
  category?: string | null;
  // WARIANT B: wskazanie istniejącej piosenki z event_songs
  event_slug?: string | null;
  song_id?: string | null;
}

export interface ChristmasConfig {
  aktywny: boolean;
  title: string;
  subtitle: string;
  event_slug: string | null;
  allow_preview: boolean;
}

interface Props {
  config: ChristmasConfig;
  quizzes: ChristmasQuiz[];
  quizTabs: ChristmasQuizTab[];
  doors: ChristmasDoor[];
  completedDays: Record<string, CompletedDay>;
  onClose: () => void;
  onOpenDay: (door: ChristmasDoor) => void;
}

type Tab = 'calendar' | 'quizzes' | 'contest';

/** Pseudolosowe, ale STAŁE rozsypanie kafelków (ten sam układ u wszystkich). */
function scatterFor(day: number) {
  const seed = (day * 9301 + 49297) % 233280;
  const r1 = seed / 233280;
  const r2 = ((day * 4517 + 7919) % 233280) / 233280;
  const r3 = ((day * 7321 + 1543) % 233280) / 233280;
  return {
    rotate: (r1 - 0.5) * 16,
    offsetY: (r2 - 0.5) * 26,
    scale: 0.94 + r3 * 0.12,
    delay: (day % 8) * 0.045,
  };
}

const Snowfall: React.FC = () => {
  const flakes = useMemo(
    () =>
      Array.from({ length: 36 }, (_, i) => ({
        id: i,
        left: (i * 37) % 100,
        size: 4 + ((i * 13) % 10),
        duration: 9 + ((i * 7) % 11),
        delay: (i % 12) * 0.9,
        drift: ((i % 5) - 2) * 24,
        opacity: 0.25 + ((i % 6) * 0.1),
      })),
    []
  );
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-0" aria-hidden="true">
      {flakes.map(f => (
        <motion.span
          key={f.id}
          initial={{ y: -60, x: 0, opacity: 0 }}
          animate={{ y: '110vh', x: f.drift, opacity: [0, f.opacity, f.opacity, 0] }}
          transition={{ duration: f.duration, delay: f.delay, repeat: Infinity, ease: 'linear' }}
          style={{ left: `${f.left}%`, width: f.size, height: f.size }}
          className="absolute rounded-full bg-white blur-[0.5px]"
        />
      ))}
    </div>
  );
};

const ChristmasOverlay: React.FC<Props> = ({
  config, quizzes, quizTabs, doors, completedDays, onClose, onOpenDay,
}) => {
  const [tab, setTab] = useState<Tab>('calendar');
  const [quizTab, setQuizTab] = useState<string>('');
  const [quizSearch, setQuizSearch] = useState('');
  const [shakeDay, setShakeDay] = useState<number | null>(null);
  const audioHintRef = useRef<HTMLDivElement>(null);

  // Dzisiejsza data lokalna
  const today = useMemo(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .split('T')[0];
  }, []);
  const todayDay = useMemo(() => {
    const [y, m, d] = today.split('-').map(Number);
    return m === 12 ? d : y >= 0 && m > 12 ? 24 : 0;
  }, [today]);

  const doorByDay = useMemo(() => {
    const map = new Map<number, ChristmasDoor>();
    doors.forEach(d => map.set(d.day, d));
    return map;
  }, [doors]);

  const statusFor = (day: number) => {
    const door = doorByDay.get(day);
    if (!door) return { state: 'empty' as const, saved: undefined };
    // Okienka wpisane wprost w christmas_doors mają własny klucz postępu
    const key = door.title
      ? `event-xmas-${door.day}-${door.id}`
      : `event-${door.event_slug ?? config.event_slug}-${door.song_id}`;
    const saved = completedDays[key];
    if (saved?.status === 'won') return { state: 'won' as const, saved };
    if (saved?.status === 'lost') return { state: 'lost' as const, saved };
    if (saved?.status === 'playing') return { state: 'playing' as const, saved };
    return { state: 'new' as const, saved };
  };

  const isLocked = (day: number) => !config.allow_preview && day > todayDay;

  const openedCount = useMemo(
    () => Array.from({ length: 24 }, (_, i) => i + 1).filter(d => {
      const s = statusFor(d).state;
      return s === 'won' || s === 'lost';
    }).length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [completedDays, doors]
  );

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const handleDay = (day: number) => {
    const door = doorByDay.get(day);
    if (isLocked(day) || !door) {
      setShakeDay(day);
      setTimeout(() => setShakeDay(null), 500);
      return;
    }
    onOpenDay(door);
  };

  // Zakładki quizów: z tabeli christmas_quiz_tabs + kategorie z samych quizów
  const allTabs = useMemo(() => {
    const list: { key: string; name: string; emoji?: string | null; playlist_url?: string | null; order: number }[] = [];
    quizTabs.forEach(t => list.push({
      key: t.name, name: t.name, emoji: t.emoji, playlist_url: t.playlist_url, order: t.order_index ?? 0,
    }));
    quizzes.forEach(q => {
      const name = (q.category || 'Świąteczne quizy').trim();
      if (!list.some(t => t.key === name)) list.push({ key: name, name, emoji: '🎬', playlist_url: null, order: 999 });
    });
    return list.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'pl'));
  }, [quizTabs, quizzes]);

  const activeTab = useMemo(
    () => allTabs.find(t => t.key === quizTab) ?? allTabs[0],
    [allTabs, quizTab]
  );

  const activePlaylistId = useMemo(
    () => (activeTab?.playlist_url ? extractYtPlaylistId(activeTab.playlist_url) : null),
    [activeTab]
  );

  const visibleQuizzes = useMemo(() => {
    const q = quizSearch.trim().toLowerCase();
    return [...quizzes]
      .filter(x => {
        const cat = (x.category || 'Świąteczne quizy').trim();
        // podczas szukania przeszukujemy WSZYSTKIE zakładki
        if (q) return `${x.title} ${x.description ?? ''}`.toLowerCase().includes(q);
        return activeTab ? cat === activeTab.key : true;
      })
      .sort((a, b) => (a.order_index ?? 999) - (b.order_index ?? 999));
  }, [quizzes, quizSearch, activeTab]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[140] overflow-y-auto bg-[#2a0608] bg-[radial-gradient(circle_at_20%_-10%,rgba(220,38,38,0.45),transparent_55%),radial-gradient(circle_at_85%_10%,rgba(21,128,61,0.35),transparent_50%),linear-gradient(180deg,#3b0a0d_0%,#1a0405_60%,#0b0203_100%)]"
    >
      <Snowfall />

      {/* dekoracje w rogach */}
      <div className="pointer-events-none absolute top-3 left-3 text-4xl opacity-70 select-none">❄️</div>
      <div className="pointer-events-none absolute top-3 right-16 text-3xl opacity-60 select-none">🎄</div>
      <div className="pointer-events-none absolute bottom-4 left-5 text-3xl opacity-50 select-none">🎁</div>
      <div className="pointer-events-none absolute bottom-6 right-6 text-3xl opacity-50 select-none">⛄</div>

      <button
        onClick={onClose}
        className="fixed right-4 top-4 z-30 p-2.5 rounded-2xl bg-black/40 hover:bg-black/60 border border-white/15 text-white/70 hover:text-white transition-all backdrop-blur-md"
        title="Zamknij i wróć do gry"
      >
        <X size={22} />
      </button>

      <div className="relative z-10 min-h-screen flex flex-col items-center px-4 py-10">
        {/* NAGŁÓWEK */}
        <div className="text-center mb-6">
          <motion.div
            animate={{ rotate: [0, 6, -6, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut' }}
            className="text-6xl mb-3"
          >
            🎅
          </motion.div>
          <h1 className="text-4xl md:text-5xl font-black text-white uppercase tracking-tight drop-shadow-[0_0_25px_rgba(248,113,113,0.45)]">
            {config.title || 'Świąteczna edycja'}
          </h1>
          <p className="text-red-200/70 text-sm mt-2 max-w-md mx-auto">
            {config.subtitle || 'Codziennie nowe okienko z muzyczną niespodzianką!'}
          </p>
        </div>

        {/* PRZEŁĄCZNIK ZAKŁADEK */}
        <div className="flex flex-wrap justify-center gap-1.5 sm:gap-2 bg-black/35 border border-white/10 rounded-2xl p-1.5 backdrop-blur-md mb-7 shadow-xl">
          <button
            onClick={() => setTab('calendar')}
            className={`px-3 sm:px-5 py-2.5 rounded-xl text-[11px] sm:text-sm font-black uppercase tracking-wide transition-all flex items-center gap-1.5 sm:gap-2 ${
              tab === 'calendar'
                ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            🎄 Kalendarz
          </button>
          <button
            onClick={() => setTab('quizzes')}
            className={`px-3 sm:px-5 py-2.5 rounded-xl text-[11px] sm:text-sm font-black uppercase tracking-wide transition-all flex items-center gap-1.5 sm:gap-2 ${
              tab === 'quizzes'
                ? 'bg-gradient-to-r from-red-600 to-rose-600 text-white shadow-lg'
                : 'text-white/50 hover:text-white hover:bg-white/5'
            }`}
          >
            🎬 Quizy
          </button>
          <button
            onClick={() => setTab('contest')}
            className={`px-3 sm:px-5 py-2.5 rounded-xl text-[11px] sm:text-sm font-black uppercase tracking-wide transition-all flex items-center gap-1.5 sm:gap-2 ${
              tab === 'contest'
                ? 'bg-gradient-to-r from-amber-400 to-yellow-500 text-slate-950 shadow-[0_0_25px_rgba(251,191,36,0.45)]'
                : 'text-amber-300/80 hover:text-amber-200 hover:bg-white/5'
            }`}
          >
            💸 Wygraj 50zł
          </button>
        </div>

        <AnimatePresence mode="wait">
          {/* ===== KALENDARZ ADWENTOWY ===== */}
          {tab === 'calendar' && (
            <motion.div
              key="calendar"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="w-full max-w-4xl"
            >
              {/* pasek postępu */}
              <div className="bg-black/30 border border-white/10 rounded-2xl p-4 mb-6 backdrop-blur-md">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-white/60 text-[10px] font-black uppercase tracking-widest flex items-center gap-1.5">
                    <Sparkles size={12} className="text-amber-300" /> Otwarte okienka
                  </span>
                  <span className="text-white font-black text-sm">{openedCount}/24</span>
                </div>
                <div className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(openedCount / 24) * 100}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className="h-full bg-gradient-to-r from-amber-400 via-red-500 to-emerald-500 rounded-full"
                  />
                </div>
              </div>

              {doors.length === 0 ? (
                <div className="text-center py-16 bg-black/25 rounded-3xl border border-white/10">
                  <span className="text-5xl mb-3 block">🎁</span>
                  <p className="text-white/60 font-bold">Okienka pojawią się wkrótce!</p>
                  <p className="text-white/30 text-xs mt-1">Zajrzyj 1 grudnia</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3 md:gap-4 pb-6">
                  {Array.from({ length: 24 }, (_, i) => i + 1).map(day => {
                    const sc = scatterFor(day);
                    const { state } = statusFor(day);
                    const locked = isLocked(day);
                    const isToday = day === todayDay;
                    const exists = doorByDay.has(day);

                    return (
                      <motion.button
                        key={day}
                        onClick={() => handleDay(day)}
                        initial={{ opacity: 0, scale: 0.6, y: 20 }}
                        animate={{
                          opacity: 1,
                          scale: sc.scale,
                          y: sc.offsetY,
                          rotate: sc.rotate,
                          x: shakeDay === day ? [0, -6, 6, -4, 4, 0] : 0,
                        }}
                        transition={{ delay: sc.delay, type: 'spring', stiffness: 220, damping: 18 }}
                        whileHover={!locked ? { scale: sc.scale * 1.09, rotate: 0, zIndex: 20 } : {}}
                        whileTap={!locked ? { scale: sc.scale * 0.95 } : {}}
                        className={`relative aspect-square rounded-2xl border-2 flex flex-col items-center justify-center overflow-hidden transition-colors shadow-xl ${
                          locked
                            ? 'bg-white/[0.04] border-white/10 cursor-not-allowed'
                            : state === 'won'
                            ? 'bg-gradient-to-br from-emerald-500/90 to-green-700/90 border-emerald-300/60'
                            : state === 'lost'
                            ? 'bg-gradient-to-br from-slate-600/80 to-slate-800/80 border-white/20'
                            : state === 'playing'
                            ? 'bg-gradient-to-br from-amber-500/85 to-orange-600/85 border-amber-300/60'
                            : isToday
                            ? 'bg-gradient-to-br from-red-500 to-rose-700 border-amber-300 shadow-[0_0_28px_rgba(251,191,36,0.55)]'
                            : 'bg-gradient-to-br from-red-700/85 to-rose-900/85 border-white/20 hover:border-amber-300/70'
                        }`}
                      >
                        {/* wstążka prezentu */}
                        {!locked && state === 'new' && (
                          <>
                            <span className="absolute inset-x-0 top-1/2 h-[6px] -translate-y-1/2 bg-amber-300/80" />
                            <span className="absolute inset-y-0 left-1/2 w-[6px] -translate-x-1/2 bg-amber-300/80" />
                          </>
                        )}

                        {isToday && !locked && state === 'new' && (
                          <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 bg-amber-300 text-red-900 text-[7px] font-black px-2 py-0.5 rounded-b-md uppercase z-20 animate-pulse">
                            Dziś!
                          </span>
                        )}

                        <span className="relative z-10 text-2xl md:text-3xl font-black text-white drop-shadow-lg">
                          {day}
                        </span>

                        <span className="relative z-10 mt-0.5 text-lg">
                          {locked ? <Lock size={16} className="text-white/35" />
                            : state === 'won' ? <CheckCircle size={18} className="text-white" />
                            : state === 'lost' ? '🎄'
                            : state === 'playing' ? '⏳'
                            : exists ? <Gift size={18} className="text-amber-200" />
                            : '❄️'}
                        </span>

                        {!exists && !locked && (
                          <span className="absolute bottom-1 text-[7px] text-white/40 font-bold uppercase">
                            wkrótce
                          </span>
                        )}
                      </motion.button>
                    );
                  })}
                </div>
              )}

              <p className="text-center text-white/25 text-[10px] mb-4">
                {config.allow_preview
                  ? '🔓 Tryb testowy — wszystkie okienka odblokowane'
                  : 'Każde okienko odblokowuje się w swoim dniu grudnia'}
              </p>
            </motion.div>
          )}

          {/* ===== QUIZY Z YOUTUBE ===== */}
          {tab === 'quizzes' && (
            <motion.div
              key="quizzes"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="w-full max-w-3xl"
            >
              <div className="bg-gradient-to-r from-red-600/25 to-rose-700/20 border border-red-400/30 rounded-2xl p-5 mb-4 text-center backdrop-blur-md">
                <Film size={30} className="mx-auto mb-2 text-red-400" />
                <h2 className="text-white font-black text-xl uppercase">{activeTab?.name || 'Quizy'}</h2>
                <p className="text-white/50 text-xs mt-1">
                  Sprawdź się w quizach wideo na moim kanale!
                </p>
              </div>

              {/* ZAKŁADKI KATEGORII */}
              {allTabs.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-2 mb-3">
                  {allTabs.map(t => (
                    <button
                      key={t.key}
                      onClick={() => { setQuizTab(t.key); setQuizSearch(''); }}
                      className={`shrink-0 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                        activeTab?.key === t.key
                          ? 'bg-gradient-to-r from-red-600 to-rose-700 text-white border-amber-300/50 shadow-lg'
                          : 'bg-black/30 text-white/50 border-white/10 hover:text-white hover:bg-black/50'
                      }`}
                    >
                      {t.emoji || '🎬'} {t.name}
                    </button>
                  ))}
                </div>
              )}

              {/* WYSZUKIWARKA */}
              <div className="relative mb-4">
                <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                <input
                  type="text"
                  value={quizSearch}
                  onChange={e => setQuizSearch(e.target.value)}
                  placeholder="Szukaj quizu..."
                  className="w-full bg-black/35 border border-white/10 rounded-2xl py-3 pl-10 pr-10 text-white text-sm placeholder:text-white/25 focus:border-red-400/60 focus:outline-none backdrop-blur-md"
                />
                {quizSearch && (
                  <button onClick={() => setQuizSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/30 hover:text-white">
                    <X size={15} />
                  </button>
                )}
              </div>

              {/* PLAYLISTA OSADZONA (gdy zakładka ma playlist_url i nie szukamy) */}
              {activePlaylistId && !quizSearch.trim() && (
                <div className="bg-black/40 border border-white/10 rounded-2xl overflow-hidden mb-4 backdrop-blur-md">
                  <iframe
                    src={`https://www.youtube.com/embed/videoseries?list=${activePlaylistId}`}
                    title={activeTab?.name || 'Playlista'}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full aspect-video"
                    loading="lazy"
                  />
                  <div className="p-3 flex items-center justify-between gap-3">
                    <p className="text-white/40 text-[10px]">
                      ▶ Wszystkie odcinki — przewijaj listę w odtwarzaczu
                    </p>
                    <a
                      href={activeTab?.playlist_url || '#'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] font-bold text-red-300 hover:text-red-200 whitespace-nowrap"
                    >
                      Otwórz na YouTube →
                    </a>
                  </div>
                </div>
              )}

              {/* LISTA QUIZÓW */}
              {visibleQuizzes.length === 0 ? (
                !activePlaylistId && (
                  <div className="text-center py-14 bg-black/25 rounded-3xl border border-white/10">
                    <span className="text-5xl mb-3 block">{quizSearch ? '🔍' : '🎬'}</span>
                    <p className="text-white/60 font-bold">
                      {quizSearch ? 'Nic nie znaleziono' : 'Quizy pojawią się wkrótce!'}
                    </p>
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  {visibleQuizzes.map(q => {
                    const vid = extractYtId(q.youtube_url);
                    const thumb = q.thumbnail_url || (vid ? `https://img.youtube.com/vi/${vid}/mqdefault.jpg` : null);
                    return (
                      <motion.a
                        key={q.id}
                        href={q.youtube_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        whileHover={{ scale: 1.015 }}
                        whileTap={{ scale: 0.99 }}
                        className="flex items-center gap-4 bg-black/30 hover:bg-black/45 border border-white/10 hover:border-red-400/50 rounded-2xl p-3 transition-all group backdrop-blur-md"
                      >
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt=""
                            className="w-28 h-16 object-cover rounded-xl shrink-0 border border-white/10"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-28 h-16 rounded-xl shrink-0 bg-gradient-to-br from-red-600 to-rose-800 flex items-center justify-center text-2xl border border-white/10">
                            {q.emoji || '🎬'}
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <p className="text-white font-bold text-sm group-hover:text-red-300 transition-colors line-clamp-2">
                            {q.title}
                          </p>
                          {q.description && (
                            <p className="text-white/40 text-xs mt-0.5 line-clamp-1">{q.description}</p>
                          )}
                        </div>
                        <div className="shrink-0 w-10 h-10 rounded-full bg-red-600/90 group-hover:bg-red-500 flex items-center justify-center transition-colors">
                          <Play size={16} fill="currentColor" className="text-white ml-0.5" />
                        </div>
                      </motion.a>
                    );
                  })}
                </div>
              )}

              <a
                href="https://www.youtube.com/@Jogiss"
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 w-full bg-red-600 hover:bg-red-500 text-white py-3.5 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-lg"
              >
                <Film size={18} /> ZOBACZ CAŁY KANAŁ
              </a>
            </motion.div>
          )}

          {/* ===== KONKURS: WYGRAJ 50 ZŁ ===== */}
          {tab === 'contest' && (
            <motion.div
              key="contest"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="w-full max-w-3xl space-y-5"
            >
              {/* Baner główny */}
              <div className="bg-gradient-to-br from-amber-500/25 via-red-600/25 to-rose-900/30 border-2 border-amber-400/50 rounded-3xl p-6 text-center backdrop-blur-md shadow-[0_0_40px_rgba(251,191,36,0.2)] relative overflow-hidden">
                <span className="inline-block bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-3">
                  🎄 Świąteczny Konkurs
                </span>
                <h2 className="text-3xl md:text-4xl font-black text-white uppercase tracking-tight">
                  Wygraj <span className="text-amber-300">50 zł</span> na Święta!
                </h2>
                <p className="text-white/70 text-sm mt-2 max-w-xl mx-auto">
                  W moim filmiku ukryłem rozsypane hasło! Odnajdź wszystkie części, ułóż hasło i wyślij je do mnie, aby powalczyć o 50 zł!
                </p>
              </div>

              {/* Wideo z konkursem */}
              <div className="bg-black/40 border border-white/15 rounded-3xl overflow-hidden backdrop-blur-md shadow-xl">
                <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-2">
                    🎬 Film konkursowy — szukaj ukrytego hasła!
                  </span>
                  <a
                    href="https://www.youtube.com/watch?v=bNlLNlqyGSM&t=142s"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-red-300 hover:text-red-200 underline whitespace-nowrap"
                  >
                    Otwórz w YouTube →
                  </a>
                </div>
                <iframe
                  src="https://www.youtube.com/embed/bNlLNlqyGSM?start=142"
                  title="Film konkursowy - Wygraj 50 zł"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full aspect-video"
                  loading="lazy"
                />
              </div>

              {/* Zasady krok po kroku */}
              <div className="bg-black/35 border border-white/10 rounded-3xl p-6 backdrop-blur-md space-y-4">
                <h3 className="text-white font-black text-lg uppercase tracking-wide flex items-center gap-2">
                  <Sparkles size={18} className="text-amber-300" /> Jak wziąć udział? (3 proste kroki)
                </h3>

                <div className="space-y-3">
                  <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-2xl p-4">
                    <span className="w-8 h-8 rounded-xl bg-amber-400 text-slate-950 font-black text-sm flex items-center justify-center shrink-0">
                      1
                    </span>
                    <div>
                      <p className="text-white font-bold text-sm">Znajdź rozsypane hasło w filmie</p>
                      <p className="text-white/60 text-xs mt-0.5 leading-relaxed">
                        Obejrzyj uważnie powyższy filmik — w różnych momentach ukryte jest rozsypane hasło. Zbierz je w całość!
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 bg-white/5 border border-amber-400/30 rounded-2xl p-4">
                    <span className="w-8 h-8 rounded-xl bg-red-600 text-white font-black text-sm flex items-center justify-center shrink-0">
                      2
                    </span>
                    <div>
                      <p className="text-white font-bold text-sm flex items-center gap-2 flex-wrap">
                        Zostaw Suba na YouTube oraz Follow na IG
                        <span className="text-[9px] bg-red-500/30 border border-red-400/40 text-red-200 px-2 py-0.5 rounded-full font-black uppercase">
                          Wymagane!
                        </span>
                      </p>
                      <p className="text-white/60 text-xs mt-0.5 leading-relaxed">
                        Aby Twoje zgłoszenie było ważne, musisz subskrybować mój kanał na YouTube (<span className="text-white font-semibold">@Jogiss</span>) oraz obserwować mój profil na Instagramie (<span className="text-amber-300 font-semibold">@jxgis_</span>).
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 bg-white/5 border border-white/10 rounded-2xl p-4">
                    <span className="w-8 h-8 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm flex items-center justify-center shrink-0">
                      3
                    </span>
                    <div>
                      <p className="text-white font-bold text-sm">Wyślij hasło na mój Instagram</p>
                      <p className="text-white/60 text-xs mt-0.5 leading-relaxed">
                        Gotowe hasło wyślij w wiadomości prywatnej na Instagramie: <span className="text-amber-300 font-black">jxgis_</span> (<span className="underline">instagram.com/jxgis_</span>).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Czas trwania i wyniki */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="bg-red-950/50 border border-red-400/25 rounded-2xl p-4">
                    <p className="text-amber-300 text-[10px] font-black uppercase tracking-widest mb-1">
                      ⏳ Czas trwania
                    </p>
                    <p className="text-white font-bold text-sm">
                      Do końca grudnia!
                    </p>
                    <p className="text-white/50 text-xs mt-0.5">
                      Nie zwlekaj — im szybciej odkryjesz hasło, tym lepiej.
                    </p>
                  </div>

                  <div className="bg-red-950/50 border border-red-400/25 rounded-2xl p-4">
                    <p className="text-amber-300 text-[10px] font-black uppercase tracking-widest mb-1">
                      🏆 Ogłoszenie wyników
                    </p>
                    <p className="text-white font-bold text-sm">
                      YouTube + strona „Co Jest Grane?”
                    </p>
                    <p className="text-white/50 text-xs mt-0.5">
                      Wyniki podam na karcie Społeczności YouTube oraz bezpośrednio na stronie.
                    </p>
                  </div>
                </div>
              </div>

              {/* Przyciski akcji */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <a
                  href="https://www.instagram.com/jxgis_"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-gradient-to-r from-pink-600 via-rose-600 to-amber-500 hover:opacity-95 text-white py-4 px-5 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-xl"
                >
                  📸 Instagram @jxgis_ (Wyślij hasło)
                </a>
                <a
                  href="https://www.youtube.com/@Jogiss?sub_confirmation=1"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-red-600 hover:bg-red-500 text-white py-4 px-5 rounded-2xl font-black text-sm transition-all flex items-center justify-center gap-2 shadow-xl"
                >
                  <Film size={18} /> Zasubskrybuj kanał @Jogiss
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <button
          onClick={onClose}
          className="mt-8 flex items-center gap-2 bg-white/10 hover:bg-white/20 border border-white/15 px-5 py-2.5 rounded-xl transition-all text-white/70 hover:text-white text-xs font-bold uppercase tracking-wider backdrop-blur-md"
        >
          <ArrowLeft size={15} /> Przejdź do zwykłej gry
        </button>

        <div ref={audioHintRef} />
      </div>
    </motion.div>
  );
};

export default ChristmasOverlay;
