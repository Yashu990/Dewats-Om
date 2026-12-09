import jsQR from "jsqr";
import { useEffect, useRef, useState } from "react";
import { Banner, Button } from "../../ui";
import "./camera.css";

/**
 * Live camera only (design doc "Live scan only" and "Capture evidence"): there is no option to pick a
 * picture from the gallery, upload a file or type a code. Camera access needs HTTPS or localhost.
 */
function useCamera() {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    if (!navigator.mediaDevices?.getUserMedia) { setError("This browser cannot open the camera. Use the app on a phone, over HTTPS."); return; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1280 } }, audio: false })
      .then((s) => {
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s;
        if (video.current) { video.current.srcObject = s; void video.current.play().then(() => setReady(true)).catch(() => setReady(true)); }
      })
      .catch((e: Error) => setError(e.name === "NotAllowedError" ? "Camera permission was refused. Allow the camera for this app in the phone settings." : "No camera found on this device."));
    return () => { cancelled = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { video, error, ready };
}

/** Reads QR codes from the live camera; calls onCode once per new code (parent decides what it means). */
export function QrScanner({ onCode, paused }: { onCode: (text: string) => void; paused?: boolean }) {
  const { video, error, ready } = useCamera();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const last = useRef<string | null>(null);
  const cb = useRef(onCode);
  cb.current = onCode;

  useEffect(() => {
    if (!ready || paused) return;
    last.current = null;
    let timer = 0;
    const tick = () => {
      const v = video.current;
      if (v && v.videoWidth) {
        const c = (canvas.current ??= document.createElement("canvas"));
        const w = Math.min(640, v.videoWidth); const h = Math.round((v.videoHeight / v.videoWidth) * w);
        c.width = w; c.height = h;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(v, 0, 0, w, h);
        const found = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" });
        if (found?.data && found.data !== last.current) { last.current = found.data; cb.current(found.data); }
      }
      timer = window.setTimeout(tick, 200);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, [ready, paused, video]);

  return (
    <div className="cam">
      {error ? <Banner tone="error">{error}</Banner> : (
        <div className="cam__view">
          <video ref={video} playsInline muted />
          <div className="cam__frame" aria-hidden />
          {!ready && <span className="cam__hint">Opening camera…</span>}
        </div>
      )}
    </div>
  );
}

export interface Photo { dataUrl: string; takenAt: string; gps: { lat: number; lng: number; accuracyM: number } | null }

function currentGps(): Promise<Photo["gps"]> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) }),
      () => resolve(null), { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  });
}

/** Draws the photo, stamps time and GPS on it and compresses it (about 300 KB, design doc "Photos"). */
async function stampedPhoto(source: CanvasImageSource, sw: number, sh: number): Promise<Photo> {
  const gps = await currentGps();
  const takenAt = new Date().toISOString();
  const w = Math.min(1280, sw); const h = Math.round((sh / sw) * w);
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(source, 0, 0, w, h);
  const stamp = `${new Date(takenAt).toLocaleString()}  ·  ${gps ? `${gps.lat.toFixed(5)}, ${gps.lng.toFixed(5)} (±${gps.accuracyM} m)` : "GPS not available"}`;
  const fs = Math.max(14, Math.round(w / 45));
  ctx.fillStyle = "rgba(28,25,23,0.6)"; ctx.fillRect(0, h - fs * 2, w, fs * 2);
  ctx.fillStyle = "#FAFAF9"; ctx.font = `${fs}px sans-serif`; ctx.fillText(stamp, fs / 2, h - fs * 0.65);
  return { dataUrl: c.toDataURL("image/jpeg", 0.7), takenAt, gps };
}

/** In-app camera for evidence photos (no gallery). */
export function PhotoCapture({ label, onPhoto }: { label: string; onPhoto: (p: Photo) => void }) {
  const { video, error, ready } = useCamera();
  const [busy, setBusy] = useState(false);
  const take = async () => {
    const v = video.current; if (!v?.videoWidth) return;
    setBusy(true);
    try { onPhoto(await stampedPhoto(v, v.videoWidth, v.videoHeight)); } finally { setBusy(false); }
  };
  return (
    <div className="cam">
      {error ? <Banner tone="error">{error}</Banner> : (
        <>
          <div className="cam__view cam__view--photo"><video ref={video} playsInline muted />{!ready && <span className="cam__hint">Opening camera…</span>}</div>
          <Button size="lg" block icon="picture" disabled={!ready || busy} onClick={() => void take()}>{busy ? "Saving…" : label}</Button>
        </>
      )}
      {error && import.meta.env.DEV && <DemoPhotoButton label={label} onPhoto={onPhoto} />}
    </div>
  );
}

/** Development only: lets the flow be tried on a computer without a camera. Not in production builds. */
function DemoPhotoButton({ label, onPhoto }: { label: string; onPhoto: (p: Photo) => void }) {
  const make = async () => {
    const c = document.createElement("canvas"); c.width = 960; c.height = 720;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#E7E5E4"; ctx.fillRect(0, 0, 960, 720);
    ctx.fillStyle = "#57534E"; ctx.font = "40px sans-serif"; ctx.fillText("Demo photo (no camera)", 260, 360);
    onPhoto(await stampedPhoto(c, 960, 720));
  };
  return <Button variant="secondary" block onClick={() => void make()}>Demo only: {label.toLowerCase()} without a camera</Button>;
}
