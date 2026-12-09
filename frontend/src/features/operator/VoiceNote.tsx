import { CONFIG_DEFAULTS } from "@dewats/contracts";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Banner, Button } from "../../ui";

/**
 * Optional voice-note on a task (design doc "Evidence": voice-note allowed, transcribed automatically;
 * at most voiceNoteMaxSeconds, 2 minutes by default).
 *
 * Recording: MediaRecorder (Chrome/Android records audio/webm, iPhone audio/mp4; the server accepts both).
 * Transcription: the server makes the transcript and its English translation after upload (lane B6).
 * Where the browser has speech recognition, the phone also writes a first transcript while recording,
 * so the operator and supervisor see text straight away; the server's transcript replaces it.
 */

export interface VoiceTranscript {
  status: "done" | "pending";
  language?: "en" | "kn";
  text?: string;
  /** "phone": written by the browser while recording; "server": from the speech-to-text service. */
  source?: "phone" | "server";
}
export interface VoiceNote { dataUrl: string; seconds: number; mimeType: string; transcript: VoiceTranscript }

const MAX = CONFIG_DEFAULTS.voiceNoteMaxSeconds;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

function pickMime() {
  for (const m of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/aac"]) if (MediaRecorder.isTypeSupported?.(m)) return m;
  return "";
}

/** Minimal shape of the browser speech-recognition API (not in TypeScript's DOM types). */
interface Recognition {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null;
  start(): void; stop(): void;
}
function makeRecognition(): Recognition | null {
  if (!CONFIG_DEFAULTS.voiceTranscriptionEnabled) return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  return Ctor ? new Ctor() : null;
}

export function VoiceRecorder({ value, onChange }: { value: VoiceNote | null; onChange: (v: VoiceNote | null) => void }) {
  const { i18n } = useTranslation();
  const lang: "en" | "kn" = i18n.language === "kn" ? "kn" : "en";
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [live, setLive] = useState("");
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const recog = useRef<Recognition | null>(null);
  const finalText = useRef("");
  const timer = useRef<number | null>(null);

  // Stop the microphone if the operator leaves the screen mid-recording.
  useEffect(() => () => { if (rec.current?.state === "recording") rec.current.stop(); recog.current?.stop(); if (timer.current) clearInterval(timer.current); }, []);

  const start = async () => {
    setError(null);
    let stream: MediaStream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { setError("The microphone is not available. Allow the microphone for this app and try again."); return; }
    const mimeType = pickMime();
    const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const chunks: Blob[] = [];
    const began = Date.now();
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      if (timer.current) { clearInterval(timer.current); timer.current = null; }
      recog.current?.stop();
      const seconds = Math.min(MAX, Math.round((Date.now() - began) / 1000));
      const blob = new Blob(chunks, { type: r.mimeType || mimeType || "audio/webm" });
      const reader = new FileReader();
      reader.onload = () => {
        const text = finalText.current.trim();
        onChange({
          dataUrl: String(reader.result), seconds, mimeType: blob.type,
          transcript: text ? { status: "done", language: lang, text, source: "phone" } : { status: "pending" },
        });
        setRecording(false);
      };
      reader.readAsDataURL(blob);
    };
    rec.current = r;
    finalText.current = ""; setLive(""); setElapsed(0);
    r.start(1000);
    setRecording(true);
    timer.current = window.setInterval(() => {
      const s = (Date.now() - began) / 1000;
      setElapsed(s);
      if (s >= MAX && r.state === "recording") r.stop(); // 2-minute cap
    }, 250);

    const sr = makeRecognition();
    if (sr) {
      sr.lang = lang === "kn" ? "kn-IN" : "en-IN";
      sr.continuous = true; sr.interimResults = true;
      sr.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i]!;
          if (res.isFinal) finalText.current += `${res[0].transcript} `; else interim += res[0].transcript;
        }
        setLive(`${finalText.current}${interim}`.trim());
      };
      sr.onerror = () => undefined; // no transcript on the phone; the server still makes one
      try { sr.start(); recog.current = sr; } catch { recog.current = null; }
    }
  };

  const stop = () => { if (rec.current?.state === "recording") rec.current.stop(); };

  if (value && !recording) {
    return (
      <div className="voice">
        <div className="row"><span className="caption">Voice-note · {mmss(value.seconds)}</span></div>
        <audio controls src={value.dataUrl} className="voice__player" />
        <div className="voice__transcript">
          <span className="caption">Transcript</span>
          {value.transcript.status === "done"
            ? <span>{value.transcript.text}</span>
            : <span className="small muted">Made automatically after the voice-note is sent.</span>}
        </div>
        <div className="row">
          <Button variant="secondary" icon="mic" onClick={() => void start()}>Record again</Button>
          <Button variant="ghost" onClick={() => onChange(null)}>Delete</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="voice">
      {recording ? (
        <>
          <div className="voice__live" role="status">
            <span className="voice__dot" aria-hidden />
            <strong>Recording {mmss(elapsed)}</strong>
            <span className="caption">of {mmss(MAX)}</span>
          </div>
          <div className="voice__meter"><div style={{ width: `${Math.min(100, (elapsed / MAX) * 100)}%` }} /></div>
          {live && <p className="small voice__heard">{live}</p>}
          <Button size="lg" block variant="secondary" icon="stop" onClick={stop}>Stop</Button>
        </>
      ) : (
        <Button size="lg" block variant="secondary" icon="mic" onClick={() => void start()}>Record a voice-note</Button>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      {!recording && <span className="caption">Optional. Up to {MAX / 60} minutes. Say what you saw or what is wrong; it is written down automatically.</span>}
    </div>
  );
}
