// Wspólne typy gry (używane przez kilka komponentów)

export interface CompletedDay {
  status: 'won' | 'lost' | 'playing';
  attempt: number;
  history: any[];
  feedback: { title: boolean; artist: boolean };
  partialPoints?: number;
  ts?: number;
}
