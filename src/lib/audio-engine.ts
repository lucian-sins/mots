/**
 * The app's one sound output: a single AudioContext, shared by every screen, for the effects
 * (sfx.ts) and the recorded words (word-clip.ts).
 *
 * What keeps sound and picture together:
 *  - Nothing is ever scheduled on a context that is not running. Browsers keep it suspended until
 *    the first tap; sounds scheduled meanwhile would all come out later, over a still picture.
 *    Here a sound has its moment: once that has passed it is dropped, and a long one that follows
 *    an animation (the shuffle) is joined where the picture is now.
 *  - A moment is a performance.now() time, the clock of the animations, and it means "heard at":
 *    the delay of the speaker or of wireless headphones is measured and taken off.
 *  - The output stays awake during a session, so headphones do not swallow the start of a word.
 *  - A phone takes the output away for its own voice, for a call or when headphones are taken off, and
 *    may not give it back. The next sound would find it stopped, so it is started again from here.
 */

/** A short sound that comes later than this is worse than silence. */
export const LATE_MS = 70;
/** An animation waits at most this long for slow (wireless) headphones. */
const MAX_LEAD_MS = 150;
const IDLE_MS = 45_000;
/** The device has stopped the output: it is started again after each of these times, until it runs. */
const RETRY_MS = [250, 500, 1000, 1000, 2000, 2000, 4000, 4000, 8000];
/** An output that was allowed to start and has not in this time never will: the next gesture opens a new one. */
const STUCK_MS = 3000;
/** A clock that goes has moved in this time. */
const STILL_MS = 400;
/** Enough not to click. */
const SHORTEST_FADE_MS = 15;
const DUCKED = 0.3;

type Bus = "fx" | "voice";

let ctx: AudioContext | null = null;
let fxBus: GainNode | null = null;
let duckBus: GainNode | null = null;
let voiceBus: GainNode | null = null;
let volume = 1;

const nowMs = () => (typeof performance === "undefined" ? Date.now() : performance.now());

// ---------------------------------------------------------------------------
// Decisions (pure, unit-tested)
// ---------------------------------------------------------------------------

export interface StartRequest {
  /** When it was asked for, and when it should be heard (performance.now() milliseconds). */
  asked: number;
  at: number;
  now: number;
  /** AudioContext.currentTime and the delay until a scheduled sound is heard, in seconds. */
  clock: number;
  latency: number;
  /** Length of the sound in seconds. */
  seconds: number;
  /** It follows a picture for its whole length: join it in the middle rather than start late. */
  join?: boolean;
  /** How late it may still come, in milliseconds. */
  late?: number;
}

/** Where to start a sound on the context's clock and how far into it, or null when its moment has gone. */
export function planStart(o: StartRequest): { when: number; offset: number } | null {
  const when = o.clock + (o.at - o.now) / 1000 - o.latency;
  if (when >= o.clock) return { when, offset: 0 };
  const behind = o.clock - when;
  if (o.join) {
    if (behind <= 0.02) return { when: o.clock, offset: 0 };
    return behind < o.seconds - 0.05 ? { when: o.clock, offset: behind } : null;
  }
  // Slow headphones are not our delay: a sound asked for just now always plays.
  return o.now - Math.max(o.asked, o.at) <= (o.late ?? LATE_MS) ? { when: o.clock, offset: 0 } : null;
}

/** Seconds from scheduling a sound to hearing it: measured when the browser can, else what it reports. */
export function outputLatency(o: { clock: number; now: number; stamp?: AudioTimestamp | null; reported?: number }): number {
  const { contextTime = 0, performanceTime = 0 } = o.stamp ?? {};
  if (contextTime > 0 && performanceTime > 0) {
    const measured = o.clock - (contextTime + (o.now - performanceTime) / 1000);
    if (measured >= 0 && measured < 0.6) return measured;
  }
  return Math.min(0.6, Math.max(0, o.reported || 0));
}

// ---------------------------------------------------------------------------
// The context
// ---------------------------------------------------------------------------

function create(): AudioContext | null {
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    const c = new Ctor({ latencyHint: "interactive" });
    duckBus = c.createGain();
    duckBus.gain.value = talking > 0 ? DUCKED : 1;
    duckBus.connect(c.destination);
    fxBus = c.createGain();
    fxBus.gain.value = volume;
    fxBus.connect(duckBus);
    voiceBus = c.createGain();
    voiceBus.connect(c.destination);
    let stopped = c.state !== "running";
    c.addEventListener("statechange", () => {
      const before = stopped;
      stopped = c.state !== "running";
      if (c !== ctx) return;
      if (!stopped) return settle();
      // From one way of standing still to another: whoever had the output has given it back.
      if (before) tries = 0;
      cutAll();
      announce();
      if (!resting) tryLater();
    });
    ctx = c;
    hum = null;
    used();
    return c;
  } catch {
    return null;
  }
}

export const audioRunning = (): boolean => ctx?.state === "running";

/** The rate sounds should be drawn or decoded at. */
export const audioRate = (): number => ctx?.sampleRate ?? 48_000;

function latencyNow(c: AudioContext): number {
  let stamp: AudioTimestamp | null = null;
  try {
    stamp = c.getOutputTimestamp?.() ?? null;
  } catch {
    // not supported: use the reported value
  }
  return outputLatency({ clock: c.currentTime, now: nowMs(), stamp, reported: c.outputLatency || c.baseLatency });
}

/** Switched off by the app itself: nobody needs it, or the app is out of sight. */
let resting = false;
/** It has run once. Until then only a gesture starts it. */
let opened = false;
/** Since when it may start and does not (performance.now(); 0: it runs, or it rests). */
let missing = 0;
/** How often it was started from here since it was last wanted. */
let tries = 0;
let retry: ReturnType<typeof setTimeout> | undefined;
let checking: ReturnType<typeof setTimeout> | undefined;

/**
 * Start (or restart) the output. Called on every gesture and when the app comes back: phones stop
 * it for calls, other apps and the lock screen ("interrupted"), and a restart is only certain
 * to be allowed inside a gesture.
 */
export function wakeAudio(gesture = false): void {
  if (typeof window === "undefined") return;
  const stuck = gesture && missing > 0 && nowMs() - missing > STUCK_MS;
  if (ctx && (stuck || ctx.state === "closed")) discard();
  const c = ctx ?? create();
  if (!c) return;
  resting = false;
  tries = 0;
  if (c.state === "running") return checkClock(c);
  if (gesture || opened) missing ||= nowMs();
  start(c);
}

function start(c: AudioContext): void {
  c.resume().then(settle, () => undefined);
  tryLater();
}

/**
 * Start it again in a while, a few times. Safari does not do it by itself, neither after its own voice nor when it
 * refused a moment ago (the app has just come back), and at the next tap it is too late for the sound of that tap.
 */
function tryLater(): void {
  clearTimeout(retry);
  if (!opened || talkers > 0 || tries >= RETRY_MS.length) return;
  retry = setTimeout(() => {
    if (!ctx || resting || audioRunning()) return;
    tries += 1;
    start(ctx);
  }, RETRY_MS[tries]);
}

/** "Running" with a clock that stands still: seen on iPhones after an interruption. Only a new start helps. */
function checkClock(c: AudioContext): void {
  if (checking !== undefined || talkers > 0) return;
  const before = c.currentTime;
  checking = setTimeout(() => {
    checking = undefined;
    if (c !== ctx || !audioRunning() || c.currentTime !== before) return;
    c.suspend().then(() => resting || start(c), () => undefined);
  }, STILL_MS);
}

/** Let go of an output that is closed or does not start any more. */
function discard(): void {
  cutAll();
  ctx?.close().catch(() => undefined);
  ctx = null;
  missing = 0;
}

type Waiting = { until: number; run: (ok: boolean) => void };
let waiting: Waiting[] = [];

/** The context changed state: start what was waiting for it and is still on time. */
function settle(): void {
  if (!audioRunning()) return;
  opened = true;
  missing = 0;
  clearTimeout(retry);
  keepAwake();
  used();
  const now = nowMs();
  const queue = waiting;
  waiting = [];
  for (const item of queue) item.run(now <= item.until);
}

/** Resolves true as soon as the output runs, or false after `ms`. */
export function audioReady(ms: number): Promise<boolean> {
  if (audioRunning()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const item: Waiting = { until: nowMs() + ms, run: resolve };
    waiting.push(item);
    setTimeout(() => {
      waiting = waiting.filter((w) => w !== item);
      resolve(audioRunning());
    }, ms);
  });
}

let installed = false;

/**
 * Listen for gestures and for the app coming back. Once per document. `wanted` says whether any
 * sound is switched on: without one the output is not even opened (a word that is asked for opens it).
 */
export function installAudio(wanted: () => boolean): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const options = { capture: true, passive: true };
  const gesture = () => {
    if (ctx || wanted()) wakeAudio(true);
  };
  // A finger going down does not count as a gesture for browsers, but it gives an output that
  // was already allowed a head start on the tap that follows.
  window.addEventListener("pointerdown", (e) => (ctx || e.pointerType === "mouse") && gesture(), options);
  for (const type of ["pointerup", "touchend", "click", "keydown"]) window.addEventListener(type, gesture, options);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      if (ctx) wakeAudio();
    } else if (background === 0) sleep();
  });
  window.addEventListener("pageshow", () => ctx && wakeAudio());
}

// ---------------------------------------------------------------------------
// Awake while a session is open, asleep when nobody needs it
// ---------------------------------------------------------------------------

let holds = 0;
let background = 0;
let hum: OscillatorNode | null = null;
let lastUse = 0;
let idleTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Keep the output awake until the returned function is called. Headphones and some speakers go to
 * sleep between sounds and lose the first syllable of the next one. The signal that prevents it is
 * 30 Hz at -80 dB: far below hearing, and low enough not to mark the tab as playing sound.
 */
export function holdAudio(options: { background?: boolean } = {}): () => void {
  holds += 1;
  if (options.background) background += 1;
  if (ctx) wakeAudio();
  keepAwake();
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    holds -= 1;
    if (options.background) background -= 1;
    keepAwake();
    announce();
    used();
  };
}

function keepAwake(): void {
  if (!ctx) return;
  if (holds > 0 && !hum && audioRunning()) {
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(ctx.destination);
    hum = ctx.createOscillator();
    hum.frequency.value = 30;
    hum.connect(gain);
    hum.start();
  } else if (holds === 0 && hum) {
    hum.stop();
    hum = null;
  }
}

/** What is sounding now. A stopped output would keep it and finish it on return, minutes later. */
const active = new Set<() => void>();

function cutAll(): void {
  for (const cut of [...active]) cut();
}

function sleep(): void {
  resting = true;
  missing = 0;
  clearTimeout(retry);
  cutAll();
  // (Also one that the device has stopped: it comes back when the app wants it, and with a fresh start.)
  if (ctx && ctx.state !== "closed") ctx.suspend().catch(() => undefined);
}

/** Restart the idle clock: the output is switched off after a while without a sound. */
function used(): void {
  lastUse = nowMs();
  if (idleTimer !== undefined) return;
  const check = () => {
    idleTimer = undefined;
    const quiet = nowMs() - lastUse;
    if (holds > 0 || talking > 0 || talkers > 0 || active.size > 0 || quiet < IDLE_MS) idleTimer = setTimeout(check, Math.max(1000, IDLE_MS - quiet));
    else sleep();
  };
  idleTimer = setTimeout(check, IDLE_MS);
}

// ---------------------------------------------------------------------------
// Playing
// ---------------------------------------------------------------------------

export interface PlayOptions {
  /** When it should be heard (performance.now() milliseconds). Default: as soon as possible. */
  at?: number;
  bus?: Bus;
  gain?: number;
  rate?: number;
  /** Milliseconds of picture this sound follows: it is joined where the picture is, never started late. */
  join?: number;
  /** How late it may still come, in milliseconds, when the output has to wake up first. Default: LATE_MS. */
  late?: number;
  /** Part of the buffer to play, in seconds, with its fades. */
  from?: number;
  to?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Runs when the sound can be heard. */
  onStart?: () => void;
}

export interface Playing {
  /** Fade out and stop. What has not begun is never heard, and what has only just begun goes as quickly as it came. */
  stop(fadeMs?: number): void;
  /** Resolves true when it sounded (to the end or until stopped), false when it was dropped. */
  done: Promise<boolean>;
}

/** Play a buffer, or drop it when its moment has gone. */
export function playBuffer(source: AudioBuffer | (() => AudioBuffer | null), options: PlayOptions = {}): Playing {
  const asked = nowMs();
  let node: AudioBufferSourceNode | null = null;
  let gain: GainNode | null = null;
  let begins = 0;
  let heard: ReturnType<typeof setTimeout> | undefined;
  let cut: () => void = () => undefined;
  let dropped = false;
  let finish: (sounded: boolean) => void = () => undefined;
  const done = new Promise<boolean>((resolve) => (finish = resolve));

  const start = () => {
    const c = ctx;
    const buffer = typeof source === "function" ? source() : source;
    if (dropped || !c || !buffer || c.state !== "running") return finish(false);
    const rate = options.rate ?? 1;
    const from = options.from ?? 0;
    const seconds = ((options.to ?? buffer.duration) - from) / rate;
    const plan = planStart({ asked, at: options.at ?? asked, now: nowMs(), clock: c.currentTime, latency: latencyNow(c), seconds, join: !!options.join, late: options.late });
    if (!plan) return finish(false);
    try {
      node = c.createBufferSource();
      node.buffer = buffer;
      node.playbackRate.value = rate;
      gain = c.createGain();
      const level = options.gain ?? 1;
      const fadeIn = Math.max(options.fadeIn ?? 0, plan.offset > 0 ? 0.012 : 0);
      const last = plan.when + seconds - plan.offset;
      if (fadeIn > 0) {
        gain.gain.setValueAtTime(0, plan.when);
        gain.gain.linearRampToValueAtTime(level, plan.when + fadeIn);
      } else gain.gain.setValueAtTime(level, plan.when);
      if (options.fadeOut) {
        gain.gain.setValueAtTime(level, Math.max(plan.when + fadeIn, last - options.fadeOut));
        gain.gain.linearRampToValueAtTime(0, last);
      }
      node.connect(gain).connect((options.bus === "voice" ? voiceBus : fxBus) as GainNode);
      const end = () => {
        if (!active.delete(end)) return;
        // Cut before it was heard: it has not started for anybody.
        clearTimeout(heard);
        gain?.disconnect();
        node = null;
        finish(true);
      };
      active.add(end);
      begins = plan.when;
      cut = end;
      node.onended = end;
      node.start(plan.when, from + plan.offset * rate, (seconds - plan.offset) * rate);
      used();
      if (options.onStart) heard = setTimeout(options.onStart, Math.max(0, (plan.when - c.currentTime + latencyNow(c)) * 1000));
    } catch {
      finish(false);
    }
  };

  if (audioRunning()) start();
  else {
    // Waking up (first tap, back from another app): worth it only while its moment lasts.
    void audioReady(Math.max(0, (options.at ?? asked) - asked) + (options.join ?? options.late ?? LATE_MS)).then(start);
  }

  return {
    done,
    stop(fadeMs = 60) {
      dropped = true;
      if (!node || !gain || !ctx) return;
      const t = ctx.currentTime;
      if (t < begins) {
        node.stop();
        finish(false);
        return cut();
      }
      const fade = Math.min(fadeMs, Math.max(SHORTEST_FADE_MS, (t - begins) * 1000));
      // The clock of an output can stand still (iPhones, after an interruption). The rest would be heard when it goes on.
      setTimeout(cut, fade + 100);
      try {
        const g = gain.gain;
        // Hold the value of the moment (not the end of a running ramp), then fade: no click.
        if (typeof g.cancelAndHoldAtTime === "function") g.cancelAndHoldAtTime(t);
        else {
          const value = g.value;
          g.cancelScheduledValues(t);
          g.setValueAtTime(value, t);
        }
        g.linearRampToValueAtTime(0, t + fade / 1000);
        node.stop(t + fade / 1000 + 0.01);
      } catch {
        // already ended
      }
    },
  };
}

/** A buffer of the context's rate from samples, or null before there is a context. */
export function toBuffer(samples: Float32Array): AudioBuffer | null {
  if (!ctx) return null;
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
  buffer.getChannelData(0).set(samples);
  return buffer;
}

/**
 * The start of a move that has sound: `performance.now()` plus what the output needs, so that the
 * first frame and the first sound come together. Give it to the animation and to the sound.
 */
export function beat(): number {
  const now = nowMs();
  if (!ctx || ctx.state !== "running" || volume === 0) return now;
  return now + Math.min(MAX_LEAD_MS, latencyNow(ctx) * 1000 + 6);
}

// ---------------------------------------------------------------------------
// Levels
// ---------------------------------------------------------------------------

/** Loudness of the effects (1 = as designed). Words are not affected. */
export function setEffectsVolume(value: number): void {
  volume = Math.max(0, value);
  if (ctx && fxBus) fxBus.gain.setTargetAtTime(volume, ctx.currentTime, 0.015);
}

let talking = 0;

/**
 * While a word is being said the effects step back (they used to be cut off). Returns the end.
 * iPhones and iPads turn everything down by themselves for the voice of the device, and by a lot:
 * done twice, nothing would be left of the effects.
 */
export function duckEffects(byDevice = false): () => void {
  if (byDevice && applePhone()) return () => undefined;
  const apply = () => {
    if (!ctx || !duckBus) return;
    const level = talking > 0 ? DUCKED : 1;
    if (audioRunning()) return void duckBus.gain.setTargetAtTime(level, ctx.currentTime, talking > 0 ? 0.02 : 0.12);
    // Standing still, a slope would only begin when it goes on, under the first effect.
    duckBus.gain.cancelScheduledValues(0);
    duckBus.gain.value = level;
  };
  talking += 1;
  apply();
  let on = true;
  return () => {
    if (!on) return;
    on = false;
    talking -= 1;
    used();
    apply();
  };
}

// ---------------------------------------------------------------------------
// iPhone: the silent switch, and the voice of the device
// ---------------------------------------------------------------------------

const applePhone = (): boolean =>
  /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

interface AudioSessionLike {
  type: string;
}

const session = (): AudioSessionLike | undefined =>
  typeof navigator === "undefined" ? undefined : (navigator as Navigator & { audioSession?: AudioSessionLike }).audioSession;

let quietTimer: ReturnType<typeof setTimeout> | undefined;
/** Recorded words being said or about to be. */
let aloud = 0;
/** Words that the device is saying with its own voice. */
let talkers = 0;

/** A recorded word is about to be said, or is over. */
export function speakAloud(on: boolean): void {
  aloud += on ? 1 : -1;
  announce();
}

/**
 * The device begins to say a word with its own voice, or is done. An iPhone may stop the output for it,
 * so that is looked after as soon as the word is over, not when the next sound is wanted.
 */
export function deviceVoice(on: boolean): void {
  talkers += on ? 1 : -1;
  announce();
  if (talkers === 0 && ctx && !resting) wakeAudio();
}

/**
 * iPhones mute Web Audio when the side switch is on silent, but not a recording that the person asked to
 * hear: a recorded word is announced as "playback". Every change of this kind makes the phone set up its
 * output anew, at once, and what sounds just then may be lost. So the game of that word keeps it, and
 * outside a game the default comes back after the word. It also goes before the device talks, whose voice
 * takes the output away from "playback" but only turns down the default, and when something else has
 * taken the output (the music of another app may go on beside the effects).
 */
function announce(): void {
  const s = session();
  if (!s) return;
  clearTimeout(quietTimer);
  const set = (type: string) => {
    try {
      if (s.type !== type) s.type = type;
    } catch {
      // not allowed: the default stays
    }
  };
  // (One that was called off leaves the next one its voice.)
  if (aloud > 0) set("playback");
  else if (talkers > 0 || !audioRunning()) set("auto");
  else if (holds === 0) quietTimer = setTimeout(() => set("auto"), 1500);
}

/** Can recorded words go through Web Audio here? Not on older iPhones, where the switch would mute them. */
export function clipsAudible(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  if (!(window.AudioContext && window.OfflineAudioContext)) return false;
  return !applePhone() || !!session();
}
