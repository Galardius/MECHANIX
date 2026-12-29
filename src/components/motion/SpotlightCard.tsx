import * as React from 'react';
import {cn} from '@/lib/utils';

export interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Adds a 1px luminous top-edge specular gradient rim (best on hero / KPI cards) */
  readonly luminous?: boolean;
  /** Optional stagger index for soft entrance cascade (0–8) */
  readonly staggerIndex?: number;
}

/**
 * React Bits–inspired Spotlight card that tracks pointer coordinates via CSS variables
 * with zero React re-renders. Automatically disabled on coarse/touch pointers.
 */
export const SpotlightCard = React.forwardRef<HTMLDivElement, SpotlightCardProps>(
  ({className, luminous = false, staggerIndex, onPointerMove, style, ...props}, ref) => {
    const handlePointerMove = React.useCallback(
      (event: React.PointerEvent<HTMLDivElement>) => {
        if (event.pointerType === 'mouse') {
          const rect = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`);
          event.currentTarget.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`);
        }
        onPointerMove?.(event);
      },
      [onPointerMove],
    );

    const mergedStyle: React.CSSProperties | undefined =
      staggerIndex !== undefined
        ? ({...style, '--stagger-index': staggerIndex} as React.CSSProperties)
        : style;

    return (
      <div
        ref={ref}
        onPointerMove={handlePointerMove}
        style={mergedStyle}
        className={cn(
          'mech-card mech-spotlight-card text-card-foreground',
          luminous && 'mech-card-luminous',
          staggerIndex !== undefined && 'mech-stagger-item',
          className,
        )}
        {...props}
      />
    );
  },
);
SpotlightCard.displayName = 'SpotlightCard';
