import { useCallback, useEffect, useRef, useState } from 'react';
import QrScanner from 'qr-scanner';
import { CameraOff, Keyboard, Loader2, ScanLine } from 'lucide-react';
import { Button, ErrorNote, Modal, cx, inputClass } from './ui';
import { formatCardCode, normaliseCardCode } from '../lib/cards';

const cameraMessage = (err) => {
  const text = String(err?.name || err?.message || err || '');
  if (/NotAllowed|Permission|denied/i.test(text)) return 'Camera access was blocked. Allow the camera for this site in the browser (the camera icon in the address bar), or type the code below.';
  if (/not found|NotFound|no camera/i.test(text)) return 'No camera was found on this device. Type the code from the card below, or use a USB scanner in the search box.';
  if (/secure|https/i.test(text)) return 'The browser only opens the camera on https or localhost. Type the code below instead.';
  return 'The camera could not start. Type the code from the card below.';
};

/**
 * "Scan card" at the counter. Reads the QR on a member's wallet card with the device camera,
 * or takes the code typed by hand. Calls onCode(code) with a clean 8-character code; onCode looks the
 * member up and throws if this shop has no such card, which is shown here so the cashier can scan again.
 */
export default function ScanCardDialog({ open, onClose, onCode }) {
  const [video, setVideo] = useState(null); // callback ref: the <video> exists only while the dialog is open
  const scanner = useRef(null);
  const handling = useRef(false);
  const [status, setStatus] = useState({ camera: 'starting', error: null, hint: null, busy: false });
  const [typed, setTyped] = useState('');

  const submit = useCallback(
    async (code) => {
      if (handling.current) return;
      handling.current = true;
      setStatus((s) => ({ ...s, busy: true, error: null, hint: null }));
      try {
        await onCode(code);
        setTyped('');
        onClose();
      } catch (err) {
        setStatus((s) => ({ ...s, busy: false, error: err }));
      } finally {
        // a short pause stops the same card being read ten times while it is still in front of the camera
        setTimeout(() => (handling.current = false), 1200);
      }
    },
    [onCode, onClose]
  );

  useEffect(() => {
    if (!open || !video) return;
    let stopped = false;
    setStatus({ camera: 'starting', error: null, hint: null, busy: false });
    const s = new QrScanner(
      video,
      (result) => {
        const code = normaliseCardCode(result?.data);
        if (code) submit(code);
        else setStatus((st) => ({ ...st, hint: 'That QR is not a Loyalty360 member card.' }));
      },
      { returnDetailedScanResult: true, highlightScanRegion: true, highlightCodeOutline: true, preferredCamera: 'environment', maxScansPerSecond: 8 }
    );
    scanner.current = s;
    s.start()
      .then(() => !stopped && setStatus((st) => ({ ...st, camera: 'on' })))
      .catch((err) => !stopped && setStatus((st) => ({ ...st, camera: 'off', cameraError: cameraMessage(err) })));
    return () => {
      stopped = true;
      s.stop();
      s.destroy();
      scanner.current = null;
    };
  }, [open, video, submit]);

  const code = normaliseCardCode(typed);

  return (
    <Modal open={open} onClose={onClose} title="Scan member card" description="Hold the QR on the customer's phone in front of the camera." width="max-w-lg">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-forest-950">
        <video ref={setVideo} className={cx('size-full object-cover', status.camera !== 'on' && 'opacity-0')} muted playsInline aria-label="Camera view" />
        {status.camera === 'starting' && (
          <p className="absolute inset-0 grid place-items-center text-sm text-white/70">
            <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Opening the camera…</span>
          </p>
        )}
        {status.camera === 'off' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-white/80">
            <CameraOff className="size-6" aria-hidden="true" />
            <p className="max-w-sm">{status.cameraError}</p>
          </div>
        )}
        {status.busy && (
          <p className="absolute inset-x-0 bottom-0 bg-forest-950/80 px-4 py-2.5 text-center text-sm font-medium text-white">
            <span className="inline-flex items-center gap-2"><Loader2 className="size-4 animate-spin" aria-hidden="true" /> Finding the member…</span>
          </p>
        )}
      </div>

      <div aria-live="polite" className="mt-3 min-h-5 text-sm text-slate">
        {status.hint && !status.error && status.hint}
      </div>
      <ErrorNote error={status.error} />

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (code) submit(code);
        }}
      >
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Card code</span>
          <Keyboard className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input
            className={cx(inputClass, 'code pl-10 uppercase placeholder:normal-case placeholder:font-sans')}
            placeholder="Or type the code, e.g. K7QM-2XRP"
            autoComplete="off"
            spellCheck={false}
            value={typed}
            onChange={(e) => setTyped(e.target.value.slice(0, 20))}
          />
        </label>
        <Button type="submit" icon={ScanLine} disabled={!code} loading={status.busy}>
          Find {code ? formatCardCode(code) : 'card'}
        </Button>
      </form>
    </Modal>
  );
}
