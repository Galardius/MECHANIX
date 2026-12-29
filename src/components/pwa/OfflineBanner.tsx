import {WifiOff} from 'lucide-react';
import {useOnlineStatus} from '@/hooks/useOnlineStatus';

export function OfflineBanner() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="no-print flex items-center justify-center gap-2 border-b border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] px-3 py-1.5 text-center text-[length:var(--fs-badge)] font-medium text-[var(--status-warning-fg)]"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>אין חיבור לרשת כרגע — טיוטות ביקורת מקומיות נשמרות במכשיר ויסתנכרנו עם חזרת הקליטה.</span>
    </div>
  );
}
