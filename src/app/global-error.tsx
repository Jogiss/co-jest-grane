'use client';

import ErrorScreen from '@/components/ErrorScreen';

// Ostatnia linia obrony: błąd w samym layoucie. Musi zawierać własne <html>/<body>.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="pl">
      <body style={{ margin: 0, background: '#020617' }}>
        <ErrorScreen error={error} reset={reset} />
      </body>
    </html>
  );
}
