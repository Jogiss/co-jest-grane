'use client';

import dynamic from 'next/dynamic';

// Ekran ładowania celowo używa INLINE styli (nie klas Tailwinda):
// jeśli plik CSS z jakiegoś powodu się nie wczyta (restart serwera, stary cache
// po wdrożeniu), użytkownik i tak zobaczy ciemny, wyśrodkowany ekran
// zamiast białej strony z małym napisem w rogu.
const GameApp = dynamic(() => import('@/components/GameApp'), {
  ssr: false,
  loading: () => (
    <div
      style={{
        minHeight: '100vh',
        background: '#020617',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 16,
        padding: 24,
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <style>{`@keyframes cjg-spin{to{transform:rotate(360deg)}}@keyframes cjg-show{to{opacity:1}}`}</style>
      <div
        style={{
          width: 48,
          height: 48,
          border: '4px solid #6366f1',
          borderTopColor: 'transparent',
          borderRadius: '50%',
          animation: 'cjg-spin 1s linear infinite',
        }}
      />
      <div style={{ color: '#818cf8', fontWeight: 900, fontSize: 24 }}>ŁADOWANIE...</div>
      <div
        style={{
          opacity: 0,
          animation: 'cjg-show .4s ease 12s forwards',
          color: 'rgba(255,255,255,.55)',
          fontSize: 13,
          textAlign: 'center',
          maxWidth: 320,
          lineHeight: 1.5,
        }}
      >
        Wczytywanie trwa dłużej niż zwykle. Sprawdź internet i{' '}
        <a href="/" style={{ color: '#a5b4fc', textDecoration: 'underline' }}>
          odśwież stronę
        </a>{' '}
        (Ctrl+Shift+R).
      </div>
    </div>
  ),
});

export default function Home() {
  return <GameApp />;
}
