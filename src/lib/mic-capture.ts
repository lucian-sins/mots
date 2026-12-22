/**
 * Record a short spoken attempt as 16 kHz mono WAV with WebAudio (not MediaRecorder: iOS Safari
 * records audio/mp4, which Azure's short-audio endpoint rejects). Browser only.
 *
 * Call `startCapture()` straight from the tap: the AudioContext is created and resumed inside
 * the gesture, which iOS requires. Recording ends by itself when the learner stops talking, or
 * after `maxSeconds`.
 */

import { ASSESS_ENDPOINT, ASSESS_MAX_SECONDS, type AssessResult } from "./speech-assess";
import { downsampleTo16k, encodeWav16 } from "./wav";

/** Loudness (RMS) above which a block counts as speech. */
const SPEECH_RMS = 0.02;
const QUIET_AFTER_SPEECH_MS = 800;
const NO_SPEECH_MS = 4000;

/** Decides when to stop: pure, fed one loudness reading per audio block. */
export class SpeechGate {
  private spoke = false;
  private quietMs = 0;
  private waitedMs = 0;
  /** "speaking" while talking, "done" after the quiet that ends a phrase, "silent" when nobody spoke. */
  push(rms: number, blockMs: number): "waiting" | "speaking" | "done" | "silent" {
    if (rms >= SPEECH_RMS) {
      this.spoke = true;
      this.quietMs = 0;
      return "speaking";
    }
    if (this.spoke) {
      this.quietMs += blockMs;
      return this.quietMs >= QUIET_AFTER_SPEECH_MS ? "done" : "speaking";
    }
    this.waitedMs += blockMs;
    return this.waitedMs >= NO_SPEECH_MS ? "silent" : "waiting";
  }
  get heardSpeech(): boolean {
    return this.spoke;
  }
}

export interface Capture {
  /** Resolves with the WAV, or null when nothing was said. Rejects when the microphone cannot be used. */
  result: Promise<Uint8Array | null>;
  stop(): void;
}

type AudioContextCtor = new () => AudioContext;

export function micCaptureSupported(): boolean {
  if (typeof window === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
  const w = window as unknown as Record<string, unknown>;
  return Boolean(w.AudioContext ?? w.webkitAudioContext);
}

export function startCapture(maxSeconds: number = ASSESS_MAX_SECONDS - 1): Capture {
  const w = window as unknown as Record<string, AudioContextCtor | undefined>;
  const Ctor = (w.AudioContext ?? w.webkitAudioContext) as AudioContextCtor;
  // Inside the tap: create and resume now, before any await.
  const context = new Ctor();
  void context.resume?.();
  let finish: (value: Uint8Array | null) => void = () => undefined;
  let fail: (reason: unknown) => void = () => undefined;
  const result = new Promise<Uint8Array | null>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  let stopped = false;
  let teardown = () => {
    stopped = true;
    void context.close().catch(() => undefined);
  };

  navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    .then((stream) => {
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop());
        return finish(null);
      }
      const source = context.createMediaStreamSource(stream);
      const processor = context.createScriptProcessor(4096, 1, 1);
      const gate = new SpeechGate();
      const blocks: Float32Array[] = [];
      let finished = false;
      const end = (keep: boolean) => {
        if (finished) return;
        finished = true;
        processor.onaudioprocess = null;
        try {
          source.disconnect();
          processor.disconnect();
        } catch {
          // already disconnected
        }
        stream.getTracks().forEach((t) => t.stop());
        const rate = context.sampleRate;
        void context.close().catch(() => undefined);
        if (!keep || !gate.heardSpeech) return finish(null);
        const total = blocks.reduce((n, b) => n + b.length, 0);
        const all = new Float32Array(total);
        let offset = 0;
        for (const b of blocks) {
          all.set(b, offset);
          offset += b.length;
        }
        finish(encodeWav16(downsampleTo16k(all, rate)));
      };
      teardown = () => end(true);
      processor.onaudioprocess = (event) => {
        const data = event.inputBuffer.getChannelData(0);
        blocks.push(new Float32Array(data));
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const state = gate.push(Math.sqrt(sum / data.length), (data.length / context.sampleRate) * 1000);
        if (state === "done") end(true);
        else if (state === "silent") end(false);
      };
      source.connect(processor);
      // A ScriptProcessor only runs when connected on; it outputs silence.
      processor.connect(context.destination);
      setTimeout(() => end(true), maxSeconds * 1000);
    })
    .catch((error) => {
      void context.close().catch(() => undefined);
      fail(error);
    });

  return { result, stop: () => teardown() };
}

export type AssessOutcome =
  | { ok: true; result: AssessResult }
  /** "unavailable": not configured / over the cap (use the browser recognizer); "failed": try again. */
  | { ok: false; reason: "unavailable" | "failed" };

/** Is the server scoring on? 204 yes, 404 no, anything else unknown (asked again later). */
export async function probeAssess(): Promise<"on" | "off" | "unknown"> {
  try {
    const response = await fetch(`${ASSESS_ENDPOINT}?probe=1`, { credentials: "same-origin" });
    return response.status === 204 ? "on" : response.status === 404 ? "off" : "unknown";
  } catch {
    return "unknown";
  }
}

export async function postAssess(wav: Uint8Array, reference: string): Promise<AssessOutcome> {
  try {
    const response = await fetch(`${ASSESS_ENDPOINT}?${new URLSearchParams({ ref: reference }).toString()}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "audio/wav" },
      body: wav as BodyInit,
    });
    if (response.status === 404 || response.status === 429) return { ok: false, reason: "unavailable" };
    if (!response.ok) return { ok: false, reason: "failed" };
    return { ok: true, result: (await response.json()) as AssessResult };
  } catch {
    return { ok: false, reason: "failed" };
  }
}
