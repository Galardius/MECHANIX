import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import {cn} from '@/lib/utils';

export const Tabs = TabsPrimitive.Root;

export const TabsList = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({className, children, ...props}, ref) => {
  const internalRef = React.useRef<HTMLDivElement | null>(null);
  const indicatorRef = React.useRef<HTMLSpanElement | null>(null);

  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      internalRef.current = node;
      if (typeof ref === 'function') {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [ref],
  );

  React.useEffect(() => {
    const listEl = internalRef.current;
    const indicatorEl = indicatorRef.current;
    if (!listEl || !indicatorEl) return;

    const updateIndicator = () => {
      const activeTab = listEl.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
      if (!activeTab) {
        indicatorEl.style.opacity = '0';
        delete listEl.dataset.indicatorReady;
        return;
      }

      const listRect = listEl.getBoundingClientRect();
      const tabRect = activeTab.getBoundingClientRect();
      if (tabRect.width === 0 || tabRect.height === 0) {
        // Non-layout environments (e.g. jsdom tests) fall back to CSS active styling
        indicatorEl.style.opacity = '0';
        delete listEl.dataset.indicatorReady;
        return;
      }

      const offsetX = tabRect.left - listRect.left;
      const offsetY = tabRect.top - listRect.top;
      indicatorEl.style.left = '0px';
      indicatorEl.style.right = 'auto';
      indicatorEl.style.top = '0px';
      indicatorEl.style.width = `${tabRect.width}px`;
      indicatorEl.style.height = `${tabRect.height}px`;
      indicatorEl.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0)`;
      indicatorEl.style.opacity = '1';
      listEl.dataset.indicatorReady = 'true';
    };

    updateIndicator();

    const mutationObserver = new MutationObserver(updateIndicator);
    mutationObserver.observe(listEl, {
      attributes: true,
      attributeFilter: ['data-state'],
      subtree: true,
      childList: true,
    });

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateIndicator) : null;
    resizeObserver?.observe(listEl);
    window.addEventListener('resize', updateIndicator, {passive: true});

    return () => {
      mutationObserver.disconnect();
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateIndicator);
    };
  }, []);

  return (
    <TabsPrimitive.List
      ref={setRefs}
      className={cn(
        'mech-tabs-list relative inline-flex max-w-full flex-wrap items-center gap-1 rounded-[var(--radius-btn)] border border-border bg-muted p-1 text-muted-foreground shadow-[var(--shadow-field-inset)]',
        className,
      )}
      {...props}
    >
      <span ref={indicatorRef} aria-hidden="true" className="mech-tabs-indicator opacity-0" />
      {children}
    </TabsPrimitive.List>
  );
});
TabsList.displayName = TabsPrimitive.List.displayName;

export const TabsTrigger = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({className, ...props}, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      'mech-tab-trigger relative z-10 inline-flex min-h-[var(--control-h-sm)] items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-nav)] border border-transparent px-3 py-1 text-[length:var(--fs-button)] font-medium text-muted-foreground transition-colors duration-[var(--duration-fast)] cursor-pointer hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-50',
      className,
    )}
    {...props}
  />
));
TabsTrigger.displayName = TabsPrimitive.Trigger.displayName;

export const TabsContent = React.forwardRef<
  React.ComponentRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({className, ...props}, ref) => (
  <TabsPrimitive.Content
    ref={ref}
    className={cn(
      'mech-animate-fade mt-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
      className,
    )}
    {...props}
  />
));
TabsContent.displayName = TabsPrimitive.Content.displayName;
