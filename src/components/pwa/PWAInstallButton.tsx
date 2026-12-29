import * as React from 'react';
import {Download, Share} from 'lucide-react';
import {usePWAInstall} from '@/hooks/usePWAInstall';
import {Button} from '@/components/ui/button';
import {DialogLayout} from '@/components/common/DialogLayout';

export interface PWAInstallButtonProps {
  readonly variant?: 'default' | 'secondary' | 'ghost' | 'outline';
  readonly size?: 'default' | 'sm' | 'xs';
  readonly className?: string;
}

export function PWAInstallButton({
  variant = 'secondary',
  size = 'sm',
  className,
}: PWAInstallButtonProps) {
  const {isInstallable, isInstalled, isIOS, promptInstall} = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = React.useState(false);

  if (isInstalled || !isInstallable) return null;

  const handleClick = async () => {
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    await promptInstall();
  };

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        onClick={() => void handleClick()}
        className={className}
      >
        <Download className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>התקנה למסך הבית</span>
      </Button>

      <DialogLayout
        open={showIOSGuide}
        onOpenChange={setShowIOSGuide}
        title="התקנת MECHANIX ב־iOS"
        description="הוסיפו את הפורטל למסך הבית לגישה מהירה בשטח במסך מלא."
        size="sm"
        footer={
          <Button type="button" onClick={() => setShowIOSGuide(false)}>
            הבנתי
          </Button>
        }
      >
        <ol className="space-y-2.5 text-[length:var(--fs-secondary)] text-foreground">
          <li className="flex items-start gap-2">
            <span className="mech-code font-semibold text-muted-foreground">1.</span>
            <span>
              לחצו על כפתור השיתוף{' '}
              <Share className="inline h-4 w-4 align-text-bottom" strokeWidth={1.75} /> בסרגל
              הדפדפן.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mech-code font-semibold text-muted-foreground">2.</span>
            <span>בחרו באפשרות ״הוספה למסך הבית״ (Add to Home Screen).</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mech-code font-semibold text-muted-foreground">3.</span>
            <span>לחצו על ״הוספה״ לאישור.</span>
          </li>
        </ol>
      </DialogLayout>
    </>
  );
}
