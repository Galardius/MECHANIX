/**
 * Camera QR scanning and pure matrix QR generation utilities.
 * - Prefers rear camera on mobile (facingMode: {ideal: 'environment'}) with desktop fallback.
 * - Uses native BarcodeDetector when available and falls back seamlessly to jsQR.
 * - Always releases MediaStream tracks cleanly when stopped.
 */

export interface VideoDeviceOption {
  readonly deviceId: string;
  readonly label: string;
}

export interface QrMatrixData {
  readonly size: number;
  readonly modules: readonly (readonly boolean[])[];
}

interface NativeBarcodeDetector {
  detect(source: CanvasImageSource): Promise<readonly {readonly rawValue?: string}[]>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (options?: {readonly formats?: readonly string[]}) => NativeBarcodeDetector;
}

export function isCameraApiSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices !== 'undefined' &&
    typeof navigator.mediaDevices.getUserMedia === 'function'
  );
}

export async function listVideoInputDevices(): Promise<readonly VideoDeviceOption[]> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.enumerateDevices !== 'function'
  ) {
    return [];
  }
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label.trim() || `מצלמה ${idx + 1}`,
      }));
  } catch {
    return [];
  }
}

export function stopMediaStream(stream: MediaStream | null): void {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {
      // Ignore already-stopped tracks
    }
  }
}

interface TorchTrackCapabilities extends MediaTrackCapabilities {
  readonly torch?: boolean;
}

interface TorchConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
}

export function supportsStreamTorch(stream: MediaStream | null): boolean {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.getCapabilities !== 'function') return false;
  try {
    const caps = track.getCapabilities() as TorchTrackCapabilities;
    return Boolean(caps.torch);
  } catch {
    return false;
  }
}

export async function setStreamTorch(stream: MediaStream | null, enabled: boolean): Promise<boolean> {
  const track = stream?.getVideoTracks()[0];
  if (!track || typeof track.applyConstraints !== 'function') return false;
  try {
    const advanced: TorchConstraintSet[] = [{torch: enabled}];
    await track.applyConstraints({advanced} as MediaTrackConstraints);
    return true;
  } catch {
    return false;
  }
}

/**
 * Requests explicit camera permission and opens a video stream.
 * Prefers rear camera on mobile; falls back to default desktop camera if environment constraint fails.
 */
export async function openQrCameraStream(preferredDeviceId?: string): Promise<MediaStream> {
  if (!isCameraApiSupported()) {
    throw new Error('הדפדפן או הסביבה הנוכחית אינם תומכים בגישה למצלמה. השתמשו בהזנה ידנית.');
  }

  const videoConstraints: MediaTrackConstraints = preferredDeviceId
    ? {deviceId: {exact: preferredDeviceId}, width: {ideal: 1280}, height: {ideal: 720}}
    : {facingMode: {ideal: 'environment'}, width: {ideal: 1280}, height: {ideal: 720}};

  try {
    return await navigator.mediaDevices.getUserMedia({
      video: videoConstraints,
      audio: false,
    });
  } catch (primaryErr) {
    // On desktop browsers where facingMode/exact constraints fail, retry with generic camera
    const errName = primaryErr instanceof DOMException ? primaryErr.name : '';
    if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
      return await navigator.mediaDevices.getUserMedia({video: true, audio: false});
    }
    throw primaryErr;
  }
}

export function mapCameraErrorToHebrew(error: unknown): string {
  if (error instanceof DOMException) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return 'הגישה למצלמה נדחתה. אשרו הרשאת מצלמה בדפדפן או הזינו את קוד הציוד ידנית.';
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return 'לא זוהתה מצלמה זמינה במכשיר זה. ניתן להמשיך באמצעות הזנה ידנית של קוד QR, מספר נכס או מספר סידורי.';
      case 'NotReadableError':
      case 'TrackStartError':
        return 'המצלמה תפוסה כרגע על ידי יישום אחר. סגרו יישומים אחרים ונסו שוב.';
      case 'SecurityError':
        return 'גישה למצלמה מחייבת חיבור מאובטח (HTTPS). ניתן להזין את הקוד ידנית.';
      default:
        return `לא ניתן להפעיל את המצלמה (${error.name}). ניתן להמשיך בהזנה ידנית.`;
    }
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'הפעלת המצלמה נכשלה. ניתן להמשיך בהזנה ידנית.';
}

/**
 * Decodes a QR code from the current video frame using native BarcodeDetector or lazy-loaded jsQR.
 */
export async function createQrFrameDecoder(): Promise<
  (video: HTMLVideoElement, canvas: HTMLCanvasElement) => Promise<string | null>
> {
  const win = typeof window !== 'undefined' ? (window as WindowWithBarcodeDetector) : undefined;
  if (win?.BarcodeDetector) {
    try {
      const detector = new win.BarcodeDetector({formats: ['qr_code']});
      return async (video: HTMLVideoElement) => {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return null;
        }
        try {
          const results = await detector.detect(video);
          const match = results.find((r) => typeof r.rawValue === 'string' && r.rawValue.trim().length > 0);
          return match?.rawValue?.trim() ?? null;
        } catch {
          return null;
        }
      };
    } catch {
      // Fall through to jsQR
    }
  }

  const jsqrMod = await import('jsqr');
  const decodeJsQr = jsqrMod.default;

  return async (video: HTMLVideoElement, canvas: HTMLCanvasElement) => {
    if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      return null;
    }
    const width = Math.min(video.videoWidth, 640);
    const scale = width / video.videoWidth;
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const decoded = decodeJsQr(imageData.data, width, height, {
      inversionAttempts: 'dontInvert',
    });
    return decoded?.data?.trim() || null;
  };
}

/**
 * Builds a pure QR boolean matrix using `qrcode` so React can render crisp vector SVG
 * without innerHTML injection or hardcoded colors.
 */
export async function buildQrMatrix(payload: string): Promise<QrMatrixData> {
  const QRCode = await import('qrcode');
  const qr = QRCode.create(payload, {errorCorrectionLevel: 'M'});
  const size = qr.modules.size;
  const modules: boolean[][] = [];
  for (let row = 0; row < size; row++) {
    const rowBits: boolean[] = [];
    for (let col = 0; col < size; col++) {
      rowBits.push(Boolean(qr.modules.get(row, col)));
    }
    modules.push(rowBits);
  }
  return {size, modules};
}

/**
 * Generates a standalone printable black-and-white SVG file string for download.
 */
export function buildStandaloneQrSvgFile(matrix: QrMatrixData, quietZone = 3): string {
  const total = matrix.size + quietZone * 2;
  const rects: string[] = [];
  for (let r = 0; r < matrix.size; r++) {
    for (let c = 0; c < matrix.size; c++) {
      if (matrix.modules[r][c]) {
        rects.push(`<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1"/>`);
      }
    }
  }
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">\n` +
    `  <rect width="100%" height="100%" fill="white"/>\n` +
    `  <g fill="black">${rects.join('')}</g>\n` +
    `</svg>`
  );
}
