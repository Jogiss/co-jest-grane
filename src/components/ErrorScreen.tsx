'use client';

// Ekran błędu z INLINE stylami (działa nawet bez CSS). Używany przez
// app/error.tsx i app/global-error.tsx — zamiast pustej białej strony
// użytkownik dostaje czytelny komunikat i przyciski naprawcze.

interface Props {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function ErrorScreen({ error, reset }: Props) {
  const btn = {
    border: 'none',
    borderRadius: 14,
    padding: '12px 22px',
    fontWeight: 800,
    fontSize: 14,
    cursor: 'pointer',
  } as const;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#020617',
        color: '#e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 14,
        padding: 24,
        textAlign: 'center',
        fontFamily: 'system-ui, sans-serif',
      }}
    >
      <div style={{ fontSize: 52 }}>🎵</div>
      <h1 style={{ fontSize: 24, fontWeight: 900, margin: 0 }}>Ups! Coś poszło nie tak</h1>
      <p style={{ color: 'rgba(255,255,255,.55)', maxWidth: 360, fontSize: 14, lineHeight: 1.5, margin: 0 }}>
        Strona napotkała błąd. Twoje postępy są bezpieczne — zapisane w przeglądarce i w chmurze.
      </p>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 6 }}>
        <button onClick={() => reset()} style={{ ...btn, background: '#4f46e5', color: '#fff' }}>
          Spróbuj ponownie
        </button>
        <button
          onClick={() => window.location.reload()}
          style={{ ...btn, background: 'rgba(255,255,255,.1)', color: '#fff' }}
        >
          Odśwież stronę
        </button>
      </div>
      {error?.digest && (
        <code style={{ fontSize: 11, color: 'rgba(255,255,255,.3)', marginTop: 8 }}>kod błędu: {error.digest}</code>
      )}
    </div>
  );
}
