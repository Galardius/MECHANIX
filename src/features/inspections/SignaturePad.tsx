import * as React from 'react';
import {Eraser, Maximize2, PenTool} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {cn} from '@/lib/utils';

export interface SignaturePadProps {
  readonly value: string | null;
  readonly onChange: (dataUrl: string | null) => void;
  readonly label?: string;
  readonly className?: string;
}

interface DrawCanvasProps {
  readonly dataUrl: string | null;
  readonly onCommit: (dataUrl: string | null) => void;
  readonly heightClass: string;
  readonly ariaLabel: string;
}

function DrawCanvas({dataUrl, onCommit, heightClass, ariaLabel}: DrawCanvasProps) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const drawingRef = React.useRef(false);
  const lastPointRef = React.useRef<{x: number; y: number} | null>(null);

  const syncBitmap = React.useCallback((sourceDataUrl: string | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(240, Math.round(rect.width));
    const height = Math.max(100, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (sourceDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
      };
      img.src = sourceDataUrl;
    }
  }, []);

  React.useEffect(() => {
    syncBitmap(dataUrl);
  }, [dataUrl, syncBitmap]);

  const getLocalPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return {x: 0, y: 0};
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const handlePointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drawingRef.current = true;
    const pt = getLocalPoint(event);
    lastPointRef.current = pt;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const styles = getComputedStyle(canvas);
    ctx.strokeStyle =
      getComputedStyle(document.documentElement).getPropertyValue('--foreground').trim() ||
      styles.color;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 0.1, pt.y + 0.1);
    ctx.stroke();
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const prev = lastPointRef.current;
    if (!canvas || !ctx || !prev) return;
    const next = getLocalPoint(event);
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(next.x, next.y);
    ctx.stroke();
    lastPointRef.current = next;
  };

  const finishStroke = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastPointRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      onCommit(canvas.toDataURL('image/png'));
    } catch {
      onCommit(null);
    }
  };

  return (
    <canvas
      ref={canvasRef}
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishStroke}
      onPointerCancel={finishStroke}
      className={cn(
        'block w-full touch-none cursor-crosshair rounded-[var(--radius-btn-sm)] border border-dashed border-border bg-card',
        heightClass,
      )}
    />
  );
}

export function SignaturePad({
  value,
  onChange,
  label = 'חתימה בכתב יד (אופציונלי לצד שם החותם)',
  className,
}: SignaturePadProps) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
          <PenTool className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{label}</span>
        </span>
        <div className="flex items-center gap-1">
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              onClick={() => onChange(null)}
              aria-label="ניקוי משטח החתימה"
            >
              <Eraser className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>ניקוי</span>
            </Button>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="xs"
            onClick={() => setExpanded(true)}
            aria-label="הגדלת משטח החתימה"
          >
            <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>הגדלה</span>
          </Button>
        </div>
      </div>

      <DrawCanvas
        dataUrl={value}
        onCommit={onChange}
        heightClass="h-[108px]"
        ariaLabel="משטח חתימה במגע"
      />

      <Sheet open={expanded} onOpenChange={setExpanded}>
        <SheetContent side="bottom" className="max-h-[90svh] sm:mx-auto sm:max-w-2xl">
          <SheetHeader>
            <SheetTitle>משטח חתימה מורחב</SheetTitle>
            <SheetDescription>
              חתמו באצבע או בעכבר. חתימה גרפית אינה מחליפה הזנת שם חותם ולחיצה מפורשת על כפתור
              החתימה.
            </SheetDescription>
          </SheetHeader>
          <SheetBody className="space-y-3">
            <DrawCanvas
              dataUrl={value}
              onCommit={onChange}
              heightClass="h-[220px] sm:h-[260px]"
              ariaLabel="משטח חתימה מורחב במגע"
            />
          </SheetBody>
          <SheetFooter className="flex flex-row items-center justify-between gap-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => onChange(null)}
              disabled={!value}
            >
              <Eraser className="h-4 w-4" strokeWidth={1.75} />
              <span>ניקוי חתימה</span>
            </Button>
            <Button type="button" onClick={() => setExpanded(false)}>
              שמירת חתימה וסגירה
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </div>
  );
}
