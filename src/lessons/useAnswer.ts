import { useCallback, useRef, useState } from 'react';
import type { SpeakResult } from '../components/SpeakPanel';

/** "Try again" this many times on one exercise counts as wrong, so an item the checker can't judge can't block anything. */
export const MAX_RETRIES = 3;

/**
 * The answer to the exercise on screen, shared by lessons, tests and review.
 * The first graded result (or the try-again cap, as wrong) settles it: later results can't change it.
 */
export function useAnswer() {
  const [answer, setAnswer] = useState<SpeakResult | null>(null);
  const [retries, setRetries] = useState(0);
  const settled = useRef(false);
  const tries = useRef(0);

  const onResult = useCallback((r: SpeakResult) => {
    if (settled.current) return;
    if (r.outcome !== 'retry') { settled.current = true; setAnswer(r); return; }
    tries.current += 1;
    setRetries(tries.current);
    if (tries.current >= MAX_RETRIES) { settled.current = true; setAnswer({ outcome: 'wrong', tonesOnly: false }); }
  }, []);

  const reset = useCallback(() => {
    settled.current = false;
    tries.current = 0;
    setAnswer(null);
    setRetries(0);
  }, []);

  return { answer, retries, firstTry: retries === 0, onResult, reset };
}
