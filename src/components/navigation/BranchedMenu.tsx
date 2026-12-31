import * as React from 'react';
import {ChevronDown} from 'lucide-react';
import {cn} from '@/lib/utils';

export interface BranchedMenuChild {
  readonly value: string;
  readonly label: string;
  readonly icon?: React.ReactNode;
}

export interface BranchedMenuItem {
  readonly value: string;
  readonly label: string;
  readonly icon?: React.ReactNode;
  readonly children?: readonly BranchedMenuChild[];
}

export interface BranchedMenuProps {
  readonly items: readonly BranchedMenuItem[];
  readonly activeValue?: string;
  readonly openValues?: readonly string[];
  readonly onSelect?: (value: string, item: BranchedMenuItem | BranchedMenuChild) => void;
  readonly onToggle?: (value: string, open: boolean) => void;
  readonly onItemIntent?: (value: string, item: BranchedMenuItem | BranchedMenuChild) => void;
  readonly color?: string;
  readonly accentColor?: string;
  readonly lineColor?: string;
  readonly rowHeight?: number;
  readonly indent?: number;
  readonly trunk?: number;
  readonly radius?: number;
  readonly lineWidth?: number;
  readonly fontSize?: number;
  readonly drawDuration?: number;
  readonly foldDuration?: number;
  readonly className?: string;
  readonly ariaLabel?: string;
}

/**
 * Native RTL React Bits–style BranchedMenu with pixel-aligned curved SVG trunk & elbow lines
 * and animated accent trace to the active sub-route.
 */
export function BranchedMenu({
  items,
  activeValue = '',
  openValues = [],
  onSelect,
  onToggle,
  onItemIntent,
  color = 'var(--sidebar-foreground)',
  accentColor = 'var(--sidebar-active-indicator)',
  lineColor = 'var(--sidebar-border)',
  rowHeight = 32,
  indent = 38,
  trunk = 16,
  radius = 9,
  lineWidth = 1.5,
  fontSize = 13.5,
  drawDuration = 240,
  foldDuration = 190,
  className,
  ariaLabel = 'ניווט ראשי',
}: BranchedMenuProps) {
  const headerHeight = rowHeight + 6;
  const openSet = React.useMemo(() => new Set(openValues), [openValues]);

  // Native RTL SVG coordinates anchored at `start-0` (right edge in RTL):
  // x=indent is the right edge; trunkX sits centered under the parent icon;
  // curved elbows bend smoothly leftward toward the child label at x=endX.
  const trunkX = indent - trunk;
  const endX = 6;

  const buildBranchPath = React.useCallback(
    (childIndex: number): {d: string; length: number} => {
      const targetY = childIndex * rowHeight + rowHeight / 2;
      const r = Math.min(radius, (trunkX - endX) / 2, targetY);
      const d = `M ${trunkX} 0 L ${trunkX} ${targetY - r} Q ${trunkX} ${targetY} ${trunkX - r} ${targetY} L ${endX} ${targetY}`;
      const verticalLen = Math.max(0, targetY - r);
      const arcLen = Math.PI * r * 0.5;
      const horizLen = Math.max(0, trunkX - r - endX);
      return {d, length: verticalLen + arcLen + horizLen + 2};
    },
    [endX, radius, rowHeight, trunkX],
  );

  return (
    <nav
      dir="rtl"
      aria-label={ariaLabel}
      className={cn('relative w-full select-none', className)}
      style={{
        ['--bm-ink' as string]: color,
        ['--bm-accent' as string]: accentColor,
        ['--bm-line' as string]: lineColor,
        ['--bm-draw' as string]: `${drawDuration}ms`,
        ['--bm-fold' as string]: `${foldDuration}ms`,
      }}
    >
      <ul className="relative space-y-0.5">
        {items.map((item) => {
          const hasChildren = Boolean(item.children && item.children.length > 0);
          const isOpen = hasChildren && openSet.has(item.value);
          const activeChildIndex = hasChildren
            ? item.children!.findIndex((c) => c.value === activeValue)
            : -1;
          const isSelfActive = item.value === activeValue;
          const isSectionActive = isSelfActive || activeChildIndex >= 0;

          const branchHeight = hasChildren ? item.children!.length * rowHeight : 0;
          const lastChildY = hasChildren
            ? (item.children!.length - 1) * rowHeight + rowHeight / 2
            : 0;
          const maxTrunkEndY = hasChildren ? Math.max(0, lastChildY - radius) : 0;

          return (
            <li key={item.value} className="relative">
              {/* Top-level row */}
              <button
                type="button"
                onClick={() => {
                  if (hasChildren) {
                    onToggle?.(item.value, !isOpen);
                    if (!isOpen) {
                      onSelect?.(item.value, item);
                    }
                  } else {
                    onSelect?.(item.value, item);
                  }
                }}
                onMouseEnter={() => onItemIntent?.(item.value, item)}
                onFocus={() => onItemIntent?.(item.value, item)}
                onTouchStart={() => onItemIntent?.(item.value, item)}
                onPointerDown={() => onItemIntent?.(item.value, item)}
                aria-current={isSelfActive ? 'page' : undefined}
                aria-expanded={hasChildren ? isOpen : undefined}
                className={cn(
                  'group relative flex w-full cursor-pointer items-center gap-2.5 rounded-[var(--radius-nav)] pe-2.5 text-start transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                  isSectionActive
                    ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                    : 'font-medium text-[var(--bm-ink)] hover:bg-[var(--sidebar-hover-bg)]',
                )}
                style={{
                  minHeight: headerHeight,
                  paddingInlineStart: Math.max(6, trunk - 10),
                  fontSize,
                }}
              >
                {/* Short active ink marker on the start rail beside the active leaf */}
                {isSelfActive && !hasChildren ? (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute start-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-full bg-[var(--bm-accent)] transition-all duration-200"
                  />
                ) : null}

                {item.icon ? (
                  <span
                    className={cn(
                      'flex h-5 w-5 shrink-0 items-center justify-center transition-colors duration-150',
                      isSectionActive
                        ? 'text-[var(--bm-accent)]'
                        : 'text-muted-foreground group-hover:text-[var(--bm-ink)]',
                    )}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                ) : null}

                <span className="flex-1 truncate">{item.label}</span>

                {hasChildren ? (
                  <ChevronDown
                    className={cn(
                      'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                      isOpen ? 'rotate-180 text-[var(--bm-accent)]' : 'rotate-0',
                    )}
                    style={{transitionDuration: `${foldDuration}ms`}}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                ) : null}
              </button>

              {/* Collapsible SVG-branched children */}
              {hasChildren && item.children ? (
                <div
                  aria-hidden={!isOpen}
                  className={cn(
                    'grid transition-[grid-template-rows,opacity] ease-out',
                    isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
                  )}
                  style={{
                    transitionDuration: `${foldDuration}ms`,
                  }}
                >
                  <div className="relative overflow-hidden">
                    {/* Native RTL trunk & curved elbow SVG layer (zero transform hacks) */}
                    <svg
                      aria-hidden="true"
                      width={indent}
                      height={branchHeight}
                      viewBox={`0 0 ${indent} ${branchHeight}`}
                      fill="none"
                      className="pointer-events-none absolute start-0 top-0"
                    >
                      {/* Solid vertical trunk line */}
                      <path
                        d={`M ${trunkX} 0 L ${trunkX} ${maxTrunkEndY}`}
                        stroke="var(--bm-line)"
                        strokeWidth={lineWidth}
                        strokeLinecap="round"
                      />

                      {/* Idle curved branches for every child */}
                      {item.children.map((child, idx) => {
                        const {d} = buildBranchPath(idx);
                        return (
                          <path
                            key={`base-${child.value}`}
                            d={d}
                            stroke="var(--bm-line)"
                            strokeWidth={lineWidth}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        );
                      })}

                      {/* Animated accent trace line drawn to the active child */}
                      {activeChildIndex >= 0
                        ? (() => {
                            const {d, length} = buildBranchPath(activeChildIndex);
                            return (
                              <path
                                key={`active-${item.children[activeChildIndex].value}`}
                                d={d}
                                stroke="var(--bm-accent)"
                                strokeWidth={lineWidth + 0.25}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                style={{
                                  strokeDasharray: length,
                                  strokeDashoffset: 0,
                                  animation: `bm-trace var(--bm-draw) cubic-bezier(0.22, 1, 0.36, 1) forwards`,
                                  ['--bm-len' as string]: length,
                                }}
                              />
                            );
                          })()
                        : null}
                    </svg>

                    {/* Child button rows aligned past the branch endpoints */}
                    <ul className="relative">
                      {item.children.map((child) => {
                        const isChildActive = child.value === activeValue;
                        return (
                          <li
                            key={child.value}
                            className="flex items-center"
                            style={{height: rowHeight, paddingInlineStart: indent}}
                          >
                            <button
                              type="button"
                              tabIndex={isOpen ? 0 : -1}
                              onClick={() => onSelect?.(child.value, child)}
                              onMouseEnter={() => onItemIntent?.(child.value, child)}
                              onFocus={() => onItemIntent?.(child.value, child)}
                              onTouchStart={() => onItemIntent?.(child.value, child)}
                              onPointerDown={() => onItemIntent?.(child.value, child)}
                              aria-current={isChildActive ? 'page' : undefined}
                              className={cn(
                                'flex h-[calc(100%-4px)] w-full cursor-pointer items-center gap-2 rounded-[var(--radius-nav)] px-2.5 text-start transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring',
                                isChildActive
                                  ? 'bg-[var(--sidebar-active-bg)] font-semibold text-[var(--sidebar-active-fg)]'
                                  : 'font-normal text-[var(--bm-ink)] opacity-75 hover:bg-[var(--sidebar-hover-bg)] hover:opacity-100',
                              )}
                              style={{fontSize: fontSize - 0.5}}
                            >
                              {child.icon ? (
                                <span
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center',
                                    isChildActive ? 'text-[var(--bm-accent)]' : 'text-muted-foreground',
                                  )}
                                  aria-hidden="true"
                                >
                                  {child.icon}
                                </span>
                              ) : null}
                              <span className="truncate">{child.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <style>{`
        @keyframes bm-trace {
          from { stroke-dashoffset: var(--bm-len, 120); }
          to { stroke-dashoffset: 0; }
        }
      `}</style>
    </nav>
  );
}
