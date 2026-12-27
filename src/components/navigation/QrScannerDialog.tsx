import * as React from 'react';
import {useNavigate} from '@tanstack/react-router';
import {AlertCircle, Cpu, QrCode, Search} from 'lucide-react';
import type {EquipmentRecord} from '@shared/types/domain';
import {mechanixService} from '@/services/demoRepository';
import {DialogLayout} from '@/components/common/DialogLayout';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Alert} from '@/components/ui/alert';
import {EquipmentStatusBadge, TechCode} from '@/components/common/StatusIndicators';

export interface QrScannerDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}

const SAMPLE_QR_CODES = [
  {label: 'התאמה יחידה', code: 'MECH:AC-OR-01'},
  {label: 'ריבוי התאמות', code: 'US-80'},
  {label: 'ללא התאמה', code: 'UNKNOWN-999'},
] as const;

export function QrScannerDialog({open, onOpenChange}: QrScannerDialogProps) {
  const navigate = useNavigate();
  const [code, setCode] = React.useState('');
  const [matches, setMatches] = React.useState<readonly EquipmentRecord[] | null>(null);
  const [searchedCode, setSearchedCode] = React.useState('');

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCode('');
      setMatches(null);
      setSearchedCode('');
    }
    onOpenChange(nextOpen);
  };

  const runLookup = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setSearchedCode(trimmed);
    const found = await mechanixService.findEquipmentByQrCode(trimmed);
    if (found.length === 1) {
      handleOpenChange(false);
      void navigate({to: '/equipment/$id', params: {id: found[0].eqId}});
      return;
    }
    setMatches(found);
  };

  return (
    <DialogLayout
      open={open}
      onOpenChange={handleOpenChange}
      title="סריקת קוד QR / זיהוי ציוד"
      description="הזינו או סרקו קוד ציוד. בעת ריבוי התאמות נדרשת בחירה מפורשת; בהיעדר התאמה המעבר נחסם."
      size="sm"
      footer={
        <Button variant="secondary" onClick={() => onOpenChange(false)}>
          סגירה
        </Button>
      }
    >
      <div className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runLookup(code);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <QrCode
              className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              strokeWidth={1.75}
            />
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="לדוגמה: MECH:AC-OR-01"
              className="mech-code ps-9"
              aria-label="קוד QR או מזהה ציוד"
            />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" strokeWidth={1.75} />
            <span>איתור</span>
          </Button>
        </form>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[length:var(--fs-badge)] text-muted-foreground">קודי הדגמה:</span>
          {SAMPLE_QR_CODES.map((sample) => (
            <Button
              key={sample.code}
              type="button"
              variant="outline"
              size="xs"
              onClick={() => {
                setCode(sample.code);
                void runLookup(sample.code);
              }}
            >
              <span>{sample.label}</span>
              <TechCode className="text-[11px] opacity-80">{sample.code}</TechCode>
            </Button>
          ))}
        </div>

        {/* Zero matches: explicitly block without fallback */}
        {matches !== null && matches.length === 0 ? (
          <Alert variant="error" title="לא נמצא ציוד תואם">
            לא אותרה רשומת ציוד עבור <TechCode>{searchedCode}</TechCode>. המערכת אינה מבצעת
            מעבר אוטומטי לציוד חלופי — בדקו את התווית ונסו שוב.
          </Alert>
        ) : null}

        {/* Multiple matches: force explicit selection */}
        {matches !== null && matches.length > 1 ? (
          <div className="space-y-2">
            <Alert variant="warning" title={`נמצאו ${matches.length} התאמות — נדרשת בחירה מפורשת`}>
              בחרו את פריט הציוד המדויק מהרשימה כדי להמשיך.
            </Alert>
            <div className="divide-y divide-border overflow-hidden rounded-[var(--radius-dropdown)] border border-border">
              {matches.map((item) => (
                <button
                  key={item.eqId}
                  type="button"
                  onClick={() => {
                    handleOpenChange(false);
                    void navigate({to: '/equipment/$id', params: {id: item.eqId}});
                  }}
                  className="flex w-full items-center justify-between gap-2 bg-card px-3 py-2.5 text-start hover:bg-secondary/70 transition-colors cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Cpu className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <div className="min-w-0">
                      <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                        {item.name}
                      </div>
                      <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
                        <TechCode>{item.eqId}</TechCode>
                        <span>·</span>
                        <span>{item.location.department}</span>
                      </div>
                    </div>
                  </div>
                  <EquipmentStatusBadge status={item.status} />
                </button>
              ))}
            </div>
          </div>
        ) : null}

        {matches === null ? (
          <div className="flex items-center gap-2 rounded-[var(--radius-nav)] border border-dashed border-border bg-secondary/40 px-3 py-2.5 text-[length:var(--fs-secondary)] text-muted-foreground">
            <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} />
            <span>מצב הדגמה מקומי — ללא גישה למצלמת המכשיר בשלב זה.</span>
          </div>
        ) : null}
      </div>
    </DialogLayout>
  );
}
