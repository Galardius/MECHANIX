import * as React from 'react';
import {Download, Printer, QrCode} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {buildStableEquipmentQrPayload} from '@shared/domain/qrPayload';
import type {EquipmentRecord} from '@shared/types/domain';
import {
  buildQrMatrix,
  buildStandaloneQrSvgFile,
  type QrMatrixData,
} from '@/lib/qrCamera';
import {DialogLayout} from '@/components/common/DialogLayout';
import {TechCode} from '@/components/common/StatusIndicators';
import {Button} from '@/components/ui/button';

export interface EquipmentQrLabelDialogProps {
  readonly equipment: EquipmentRecord | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

export function EquipmentQrLabelDialog({
  equipment,
  open,
  onOpenChange,
}: EquipmentQrLabelDialogProps) {
  const [matrix, setMatrix] = React.useState<QrMatrixData | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const payload = React.useMemo(
    () => (equipment ? buildStableEquipmentQrPayload(equipment) : ''),
    [equipment],
  );

  React.useEffect(() => {
    if (!open || !payload) {
      return;
    }
    let cancelled = false;
    void buildQrMatrix(payload)
      .then((m) => {
        if (!cancelled) {
          setError(null);
          setMatrix(m);
        }
      })
      .catch(() => {
        if (!cancelled) setError('לא ניתן ליצור תמונת QR עבור מזהה זה.');
      });
    return () => {
      cancelled = true;
    };
  }, [open, payload]);

  if (!equipment) {
    return null;
  }

  const locationSummary = [
    equipment.location.building,
    equipment.location.department,
    equipment.location.floor,
    equipment.location.room,
  ]
    .filter(Boolean)
    .join(' · ');

  const handleDownloadSvg = () => {
    if (!matrix) return;
    const svgContent = buildStandaloneQrSvgFile(matrix);
    const blob = new Blob([svgContent], {type: 'image/svg+xml;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `mechanix-qr-${equipment.eqId}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const quietZone = 3;
  const totalViewBox = matrix ? matrix.size + quietZone * 2 : 29;

  return (
    <DialogLayout
      open={open}
      onOpenChange={onOpenChange}
      title="תווית זיהוי וקוד QR לציוד"
      description="הקוד כולל מזהה ציוד יציב בלבד ללא מידע רגיש או פרטים אישיים — מותאם להדפסה בשחור־לבן."
      size="sm"
      footer={
        <>
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            סגירה
          </Button>
          <Button type="button" variant="secondary" disabled={!matrix} onClick={handleDownloadSvg}>
            <Download className="h-4 w-4" strokeWidth={1.75} />
            <span>הורדת SVG</span>
          </Button>
          <Button type="button" disabled={!matrix} onClick={() => window.print()}>
            <Printer className="h-4 w-4" strokeWidth={1.75} />
            <span>הדפסת תווית</span>
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div
          data-testid="equipment-qr-label-card"
          className="print-qr-label rounded-[var(--radius-card)] border-2 border-foreground/80 bg-card p-4 text-foreground"
        >
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="mech-wordmark text-[length:var(--fs-table)] font-bold tracking-wider">
              {APP_BRAND_NAME}
            </span>
            <span className="text-[length:var(--fs-badge)] font-medium text-muted-foreground">
              תווית זיהוי ציוד
            </span>
          </div>

          <div className="mt-3 flex flex-col items-center gap-3 sm:flex-row sm:items-start">
            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-[var(--radius-nav)] border border-border bg-white p-2 text-black">
              {error ? (
                <div className="text-center text-[length:var(--fs-badge)] text-muted-foreground">
                  {error}
                </div>
              ) : matrix ? (
                <svg
                  role="img"
                  aria-label={`קוד QR עבור ${equipment.eqId}`}
                  viewBox={`0 0 ${totalViewBox} ${totalViewBox}`}
                  shapeRendering="crispEdges"
                  className="h-full w-full"
                >
                  {matrix.modules.map((row, rIdx) =>
                    row.map((cell, cIdx) =>
                      cell ? (
                        <rect
                          key={`${rIdx}-${cIdx}`}
                          x={cIdx + quietZone}
                          y={rIdx + quietZone}
                          width={1}
                          height={1}
                          fill="currentColor"
                        />
                      ) : null,
                    ),
                  )}
                </svg>
              ) : (
                <QrCode className="h-8 w-8 text-muted-foreground" strokeWidth={1.75} />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5 text-center sm:text-start">
              <div className="text-[length:var(--fs-body)] font-bold text-foreground">
                {equipment.name}
              </div>
              <div className="text-[length:var(--fs-secondary)] font-semibold">
                מזהה: <TechCode>{equipment.eqId}</TechCode>
              </div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                קוד QR: <TechCode className="text-foreground">{payload}</TechCode>
              </div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                מיקום: {locationSummary}
              </div>
              {equipment.assetNumber ? (
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                  מספר נכס: <TechCode className="text-foreground">{equipment.assetNumber}</TechCode>
                </div>
              ) : null}
              {equipment.serialNumber ? (
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                  מספר סידורי:{' '}
                  <TechCode className="text-foreground">{equipment.serialNumber}</TechCode>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </DialogLayout>
  );
}
