import * as React from 'react';
import {useNavigate} from '@tanstack/react-router';
import {
  Camera,
  CameraOff,
  Cpu,
  Flashlight,
  FlashlightOff,
  QrCode,
  RefreshCw,
  Search,
} from 'lucide-react';
import {extractEquipmentCodeFromScan} from '@shared/domain/qrPayload';
import type {EquipmentRecord} from '@shared/types/domain';
import {getMechanixDataService, resolveDataProviderMode} from '@/services/providerFactory';
import {
  createQrFrameDecoder,
  isCameraApiSupported,
  listVideoInputDevices,
  mapCameraErrorToHebrew,
  openQrCameraStream,
  setStreamTorch,
  stopMediaStream,
  supportsStreamTorch,
  type VideoDeviceOption,
} from '@/lib/qrCamera';
import {DialogLayout} from '@/components/common/DialogLayout';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Alert} from '@/components/ui/alert';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {EquipmentStatusBadge, TechCode} from '@/components/common/StatusIndicators';

export interface QrScannerDialogProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly autoStartCamera?: boolean;
}

const SAMPLE_QR_CODES = [
  {label: 'התאמה יחידה', code: 'MECH:AC-OR-01'},
  {label: 'ריבוי התאמות', code: 'US-80'},
  {label: 'ללא התאמה', code: 'UNKNOWN-999'},
] as const;

type CameraState = 'idle' | 'requesting' | 'scanning' | 'error';

export function QrScannerDialog({
  open,
  onOpenChange,
  autoStartCamera = false,
}: QrScannerDialogProps) {
  const navigate = useNavigate();
  const isDemoMode = resolveDataProviderMode() === 'demo';
  const [code, setCode] = React.useState('');
  const [matches, setMatches] = React.useState<readonly EquipmentRecord[] | null>(null);
  const [searchedCode, setSearchedCode] = React.useState('');

  // Camera scanning state
  const [cameraState, setCameraState] = React.useState<CameraState>('idle');
  const [cameraError, setCameraError] = React.useState<string | null>(null);
  const [devices, setDevices] = React.useState<readonly VideoDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = React.useState<string>('');
  const [lastScannedRaw, setLastScannedRaw] = React.useState<string | null>(null);
  const [torchSupported, setTorchSupported] = React.useState(false);
  const [torchEnabled, setTorchEnabled] = React.useState(false);

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const scanningActiveRef = React.useRef(false);
  const autoStartedForOpenRef = React.useRef(false);

  const cameraSupported = isCameraApiSupported();

  const releaseCameraHardware = React.useCallback(() => {
    scanningActiveRef.current = false;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const stopCamera = React.useCallback(() => {
    releaseCameraHardware();
    setTorchSupported(false);
    setTorchEnabled(false);
    setCameraState((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, [releaseCameraHardware]);

  const resetDialog = React.useCallback(() => {
    stopCamera();
    setCode('');
    setMatches(null);
    setSearchedCode('');
    setCameraError(null);
    setCameraState('idle');
    setLastScannedRaw(null);
    autoStartedForOpenRef.current = false;
  }, [stopCamera]);

  // Always release camera tracks when dialog closes or component unmounts
  React.useEffect(() => {
    if (!open) {
      releaseCameraHardware();
      autoStartedForOpenRef.current = false;
    }
    return () => {
      releaseCameraHardware();
    };
  }, [open, releaseCameraHardware]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetDialog();
    }
    onOpenChange(nextOpen);
  };

  const runLookup = React.useCallback(
    async (rawInput: string) => {
      const cleaned = extractEquipmentCodeFromScan(rawInput);
      if (!cleaned) return;
      setSearchedCode(cleaned);
      const found = await getMechanixDataService().findEquipmentByQrCode(cleaned);
      if (found.length === 1) {
        resetDialog();
        onOpenChange(false);
        void navigate({to: '/equipment/$id', params: {id: found[0].eqId}});
        return;
      }
      setMatches(found);
    },
    [navigate, onOpenChange, resetDialog],
  );

  const startCamera = React.useCallback(
    async (deviceIdOverride?: string) => {
      stopCamera();
      setCameraError(null);
      setCameraState('requesting');
      setLastScannedRaw(null);

      try {
        const stream = await openQrCameraStream(deviceIdOverride || selectedDeviceId || undefined);
        streamRef.current = stream;
        setTorchSupported(supportsStreamTorch(stream));
        setTorchEnabled(false);

        // Populate available video inputs after permission is granted
        const available = await listVideoInputDevices();
        setDevices(available);
        if (!deviceIdOverride && !selectedDeviceId && available.length > 0) {
          const activeTrack = stream.getVideoTracks()[0];
          const activeId = activeTrack?.getSettings?.().deviceId;
          if (activeId) {
            setSelectedDeviceId(activeId);
          }
        }

        const videoEl = videoRef.current;
        if (!videoEl) {
          stopMediaStream(stream);
          streamRef.current = null;
          setCameraState('idle');
          return;
        }

        videoEl.srcObject = stream;
        await videoEl.play();

        const decodeFrame = await createQrFrameDecoder();
        scanningActiveRef.current = true;
        setCameraState('scanning');

        let lastAttemptMs = 0;
        const tick = (nowMs: number) => {
          if (!scanningActiveRef.current) return;

          if (nowMs - lastAttemptMs >= 160 && videoRef.current && canvasRef.current) {
            lastAttemptMs = nowMs;
            void decodeFrame(videoRef.current, canvasRef.current).then((decodedText) => {
              if (!scanningActiveRef.current || !decodedText) return;
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                navigator.vibrate(40);
              }
              stopCamera();
              const extracted = extractEquipmentCodeFromScan(decodedText);
              setLastScannedRaw(extracted);
              setCode(extracted);
              void runLookup(extracted);
            });
          }

          if (scanningActiveRef.current) {
            rafRef.current = window.requestAnimationFrame(tick);
          }
        };

        rafRef.current = window.requestAnimationFrame(tick);
      } catch (err) {
        stopCamera();
        setCameraError(mapCameraErrorToHebrew(err));
        setCameraState('error');
      }
    },
    [runLookup, selectedDeviceId, stopCamera],
  );

  // Instant camera activation on mobile field scan button when camera API is available
  React.useEffect(() => {
    if (open && autoStartCamera && cameraSupported && !autoStartedForOpenRef.current) {
      autoStartedForOpenRef.current = true;
      const timer = window.setTimeout(() => {
        void startCamera();
      }, 60);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [open, autoStartCamera, cameraSupported, startCamera]);

  const handleToggleTorch = async () => {
    const next = !torchEnabled;
    const ok = await setStreamTorch(streamRef.current, next);
    if (ok) {
      setTorchEnabled(next);
    }
  };

  return (
    <DialogLayout
      open={open}
      onOpenChange={handleOpenChange}
      title="סריקת קוד QR / זיהוי ציוד"
      description="סרקו תווית QR באמצעות המצלמה או הזינו קוד QR, מזהה ציוד, מספר נכס או מספר סידורי. בהיעדר התאמה המעבר נחסם; בריבוי התאמות נדרשת בחירה מפורשת."
      size="sm"
      footer={
        <Button variant="secondary" onClick={() => handleOpenChange(false)}>
          סגירה
        </Button>
      }
    >
      <div className="space-y-4">
        {/* Camera Scanner Section (Explicit Permission Request) */}
        <div className="space-y-2.5 rounded-[var(--radius-card)] border border-border bg-secondary/25 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[length:var(--fs-secondary)] font-semibold text-foreground">
              <Camera className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <span>סריקה באמצעות מצלמה</span>
            </div>
            <div className="flex items-center gap-1.5">
              {cameraState === 'scanning' && torchSupported ? (
                <Button
                  type="button"
                  variant={torchEnabled ? 'default' : 'secondary'}
                  size="sm"
                  onClick={() => void handleToggleTorch()}
                  aria-label={torchEnabled ? 'כיבוי פנס' : 'הדלקת פנס'}
                  aria-pressed={torchEnabled}
                >
                  {torchEnabled ? (
                    <FlashlightOff className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Flashlight className="h-4 w-4" strokeWidth={1.75} />
                  )}
                  <span>{torchEnabled ? 'כיבוי פנס' : 'פנס'}</span>
                </Button>
              ) : null}
              {cameraState === 'scanning' || cameraState === 'requesting' ? (
                <Button type="button" variant="destructive" size="sm" onClick={stopCamera}>
                  <CameraOff className="h-4 w-4" strokeWidth={1.75} />
                  <span>עצירת סריקה</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!cameraSupported}
                  onClick={() => void startCamera()}
                >
                  <Camera className="h-4 w-4" strokeWidth={1.75} />
                  <span>הפעלת מצלמה לסריקה</span>
                </Button>
              )}
            </div>
          </div>

          {!cameraSupported ? (
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">
              הדפדפן או סביבת ההרצה אינם חושפים גישה למצלמה. השתמשו בהזנה הידנית להלן.
            </p>
          ) : null}

          {devices.length > 1 ? (
            <div className="flex items-center gap-2">
              <Select
                value={selectedDeviceId}
                onValueChange={(nextDevice) => {
                  setSelectedDeviceId(nextDevice);
                  if (cameraState === 'scanning') {
                    void startCamera(nextDevice);
                  }
                }}
              >
                <SelectTrigger className="h-8 text-[length:var(--fs-badge)]" aria-label="בחירת מצלמה">
                  <SelectValue placeholder="בחירת מצלמה" />
                </SelectTrigger>
                <SelectContent>
                  {devices.map((dev) => (
                    <SelectItem key={dev.deviceId} value={dev.deviceId}>
                      {dev.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {cameraState === 'scanning' ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="הפעלת מצלמה מחדש"
                  onClick={() => void startCamera(selectedDeviceId)}
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Button>
              ) : null}
            </div>
          ) : null}

          {/* Video Viewfinder */}
          <div
            className={
              cameraState === 'scanning' || cameraState === 'requesting'
                ? 'relative overflow-hidden rounded-[var(--radius-nav)] border border-border bg-muted'
                : 'hidden'
            }
          >
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              aria-label="תצוגת מצלמה לסריקת קוד QR"
              className="aspect-[3/4] max-h-[50dvh] w-full object-cover sm:aspect-video sm:max-h-none"
            />
            {cameraState === 'scanning' ? (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="h-44 w-44 rounded-[var(--radius-card)] border-2 border-primary sm:h-36 sm:w-36" />
              </div>
            ) : null}
            <div className="border-t border-border bg-card/90 px-2.5 py-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
              {cameraState === 'requesting'
                ? 'מבקש אישור גישה למצלמה...'
                : 'כוונו את קוד ה־QR למרכז המסגרת — הסריקה מתבצעת מקומית ללא שמירת וידאו.'}
            </div>
          </div>

          <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

          {cameraError ? (
            <Alert variant="warning" title="גישה למצלמה אינה זמינה">
              {cameraError}
            </Alert>
          ) : null}

          {lastScannedRaw ? (
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              קוד שנסרק: <TechCode className="font-semibold text-foreground">{lastScannedRaw}</TechCode>
            </div>
          ) : null}
        </div>

        {/* Manual Code Entry Fallback */}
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
              placeholder="קוד QR, מזהה ציוד, מספר נכס או מספר סידורי..."
              className="mech-code ps-9"
              aria-label="קוד QR או מזהה ציוד"
            />
          </div>
          <Button type="submit">
            <Search className="h-4 w-4" strokeWidth={1.75} />
            <span>איתור</span>
          </Button>
        </form>

        {isDemoMode ? (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[length:var(--fs-badge)] text-muted-foreground">קודי בדיקה מהירה:</span>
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
        ) : null}

        {/* Zero matches: explicitly block without fallback */}
        {matches !== null && matches.length === 0 ? (
          <Alert variant="error" title="לא נמצא ציוד תואם">
            לא אותרה רשומת ציוד עבור <TechCode>{searchedCode}</TechCode>. המערכת אינה מבצעת
            מעבר אוטומטי לציוד חלופי — בדקו את התווית, המספר הסידורי או מספר הנכס ונסו שוב.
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
                  className="flex w-full cursor-pointer items-center justify-between gap-2 bg-card px-3 py-2.5 text-start transition-colors hover:bg-secondary/70"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Cpu className="h-4 w-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
                    <div className="min-w-0">
                      <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                        {item.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                        <TechCode>{item.eqId}</TechCode>
                        <span>·</span>
                        <span>{item.location.department}</span>
                        {item.serialNumber ? (
                          <>
                            <span>·</span>
                            <span>
                              סידורי: <TechCode>{item.serialNumber}</TechCode>
                            </span>
                          </>
                        ) : null}
                        {item.assetNumber ? (
                          <>
                            <span>·</span>
                            <span>
                              נכס: <TechCode>{item.assetNumber}</TechCode>
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <EquipmentStatusBadge status={item.status} />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </DialogLayout>
  );
}
