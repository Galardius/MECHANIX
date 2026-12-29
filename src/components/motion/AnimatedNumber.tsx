import * as React from 'react';
import {cn} from '@/lib/utils';

export interface AnimatedNumberProps {
  readonly value: number;
  readonly durationMs?: number;
  readonly className?: string;
  readonly format?: (val: number) => string;
}

function prefersInstantNumbers(): boolean {
  if (import.meta.env.MODE === 'test') return true;
  if (typeof window === 'undefined') return true;
  if (document.documentElement.dataset.reducedMotion === 'true') return true;
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
}

/**
 * React Bits–inspired tabular CountUp metric counter.
 * Uses rAF with ease-out-expo settling and renders instantaneously under reduced motion.
 */
export function AnimatedNumber({
  value,
  durationMs = 420,
  className,
  format = (n) => n.toLocaleString('he-IL'),
}: AnimatedNumberProps) {
  const instant = prefersInstantNumbers();
  const [displayed, setDisplayed] = React.useState(value);
  const fromRef = React.useRef(instant ? value : 0);

  React.useEffect(() => {
    if (instant) {
      fromRef.current = value;
      return;
    }

    const startValue = fromRef.current;
    const delta = value - startValue;
    if (delta === 0) return;

    let rafId = 0;
    let startTime: number | null = null;

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / durationMs, 1);
      // Ease-out expo for crisp, responsive numeric settling
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      const current = Math.round(startValue + delta * eased);
      setDisplayed(current);

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = value;
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      fromRef.current = value;
    };
  }, [value, durationMs, instant]);

  const renderedValue = instant ? value : displayed;

  return <span className={cn('tabular-nums', className)}>{format(renderedValue)}</span>;
}
