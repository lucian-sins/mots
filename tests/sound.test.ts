import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LATE_MS, outputLatency, planStart } from "../src/lib/audio-engine";
import { INTERFACE_SOUNDS } from "../src/lib/sfx";
import { SOUNDS, type SoundName, drawSound, hitOffset, loudness } from "../src/lib/sound-synth";
import { DEAL_LAND_MS, DEAL_MS, FLIP_LAND_MS, FLIP_MS, FLIP_TURN_MS, SHUFFLE_CARDS, SHUFFLE_MS, SHUFFLE_SQUARE_MS, shuffleLanding } from "../src/lib/timeline";
import { trimWord } from "../src/lib/word-clip";

const RATE = 48_000;
const names = Object.keys(SOUNDS) as SoundName[];
const peakOf = (s: Float32Array) => s.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
const at = (s: Float32Array, ms: number, width = 6) => peakOf(s.slice(Math.round(((ms - width / 2) * RATE) / 1000), Math.round(((ms + width / 2) * RATE) / 1000)));

describe("the drawn sounds", () => {
  it.each(names)("%s is audible, never clips and is silent at both ends", (name) => {
    const s = drawSound(name, RATE);
    expect(s.every(Number.isFinite)).toBe(true);
    expect(peakOf(s)).toBeGreaterThan(0.02);
    expect(peakOf(s)).toBeLessThanOrEqual(0.91);
    // A step at either end would be heard as a click.
    expect(Math.abs(s[0])).toBe(0);
    expect(Math.abs(s[s.length - 1])).toBeLessThan(1e-4);
    // No constant offset either.
    expect(Math.abs(s.reduce((a, x) => a + x, 0) / s.length)).toBeLessThan(0.002);
    expect(loudness(s, RATE)).toBeCloseTo(SOUNDS[name].loud, 0);
  });

  it("is the same sound at another sample rate, and every time", () => {
    for (const name of names) {
      const a = drawSound(name, RATE);
      const b = drawSound(name, 44_100);
      expect(b.length / 44_100).toBeCloseTo(a.length / RATE, 2);
      expect(loudness(b, 44_100)).toBeCloseTo(loudness(a, RATE), 0);
    }
    expect(drawSound("shuffle", RATE)).toEqual(drawSound("shuffle", RATE));
  });

  it("keeps the interface clearly quieter than the games, and short", () => {
    const quietestReward = Math.min(...(["correct", "combo", "fanfare", "wrong", "almost"] as const).map((n) => SOUNDS[n].loud));
    for (const name of INTERFACE_SOUNDS) {
      expect(SOUNDS[name].loud).toBeLessThanOrEqual(quietestReward - 8);
      expect(drawSound(name, RATE).length / RATE).toBeLessThan(0.45);
    }
  });
});

describe("sound and picture read the same clock", () => {
  it("every card of the shuffle has its tick where the card lands", () => {
    const s = drawSound("shuffle", RATE);
    for (let i = 0; i < SHUFFLE_CARDS; i++) {
      const landing = shuffleLanding(i);
      expect(at(s, landing + 2)).toBeGreaterThan(3 * at(s, landing - 22, 8));
    }
    expect(at(s, SHUFFLE_SQUARE_MS + 3)).toBeGreaterThan(0.1);
    // Silence between the split and the riffle: nothing sounds without a move.
    expect(at(s, 270, 40)).toBeLessThan(0.002);
  });

  it("the riffle speeds up and is over before the deck is squared", () => {
    const landings = Array.from({ length: SHUFFLE_CARDS }, (_, i) => shuffleLanding(i));
    const gaps = landings.slice(1).map((x, i) => x - landings[i]);
    expect(gaps.every((g, i) => g > 0 && (i === 0 || g < gaps[i - 1]))).toBe(true);
    expect(landings[SHUFFLE_CARDS - 1]).toBeLessThan(SHUFFLE_SQUARE_MS - 40);
    expect(SHUFFLE_SQUARE_MS).toBeLessThan(SHUFFLE_MS);
  });

  it("a dealt card and a turned card slap the table when they touch it", () => {
    expect(hitOffset("deal")).toBe(DEAL_LAND_MS);
    const deal = drawSound("deal", RATE);
    expect(at(deal, DEAL_LAND_MS + 3)).toBeCloseTo(peakOf(deal), 1);
    const flip = drawSound("flip", RATE);
    expect(at(flip, FLIP_LAND_MS + 3)).toBeGreaterThan(5 * at(flip, FLIP_LAND_MS - 12));
    expect(FLIP_TURN_MS).toBeLessThan(FLIP_LAND_MS);
    expect(FLIP_LAND_MS).toBeLessThan(FLIP_MS);
    expect(DEAL_LAND_MS).toBeLessThan(DEAL_MS);
  });
});

describe("when a sound starts", () => {
  const base = { asked: 1000, at: 1000, now: 1000, clock: 5, latency: 0.02, seconds: 0.3 };

  it("compensates the delay of the output", () => {
    // Asked to be heard in 100 ms with 20 ms of latency: scheduled 80 ms from now.
    expect(planStart({ ...base, at: 1100 })).toEqual({ when: 5.08, offset: 0 });
  });
  it("plays at once what was asked for now, however slow the headphones are", () => {
    expect(planStart({ ...base, latency: 0.25 })).toEqual({ when: 5, offset: 0 });
  });
  it("drops a short sound whose moment has gone while the output was waking up", () => {
    expect(planStart({ ...base, now: 1000 + LATE_MS - 5 })).toEqual({ when: 5, offset: 0 });
    expect(planStart({ ...base, now: 1000 + LATE_MS + 5 })).toBeNull();
    expect(planStart({ ...base, now: 4000 })).toBeNull();
  });
  it("joins a sound that follows a picture where the picture is, never late", () => {
    const shuffle = { ...base, seconds: 1.1, join: true };
    const joined = planStart({ ...shuffle, now: 1400 });
    expect(joined?.when).toBe(5);
    expect(joined?.offset).toBeCloseTo(0.42, 5);
    // The shuffle is over: silence, not a shuffle over a still card.
    expect(planStart({ ...shuffle, now: 2100 })).toBeNull();
  });
  it("measures the delay when the browser can, and does not believe nonsense", () => {
    expect(outputLatency({ clock: 10, now: 2000, stamp: { contextTime: 9.9, performanceTime: 1950 }, reported: 0.2 })).toBeCloseTo(0.05, 6);
    expect(outputLatency({ clock: 10, now: 2000, stamp: { contextTime: 0, performanceTime: 0 }, reported: 0.12 })).toBe(0.12);
    expect(outputLatency({ clock: 10, now: 2000, stamp: { contextTime: 3, performanceTime: 1990 }, reported: 0.03 })).toBe(0.03);
    expect(outputLatency({ clock: 10, now: 2000, stamp: null, reported: Number.NaN })).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// The engine on a pretend browser
// ---------------------------------------------------------------------------

interface Started {
  when: number;
  offset: number;
  duration: number;
}

function fakeAudio(allowed: () => boolean, wakes: () => number = () => 0) {
  const started: Started[] = [];
  const stopped: number[] = [];
  /** When a sound was taken off the output (performance.now()). */
  const cut: number[] = [];
  const contexts: FakeContext[] = [];
  const param = () => {
    const p = { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime: (value: number) => void (p.value = value), cancelScheduledValues() {} };
    return p;
  };
  const node = () => ({ connect: (to: unknown) => to, disconnect: () => void cut.push(performance.now()) });
  class FakeContext {
    state = "suspended";
    sampleRate = RATE;
    baseLatency = 0.01;
    outputLatency = 0.02;
    destination = {};
    /** The first two are the way of the effects: turned down while a word is said, and their volume. */
    gains: { gain: ReturnType<typeof param> }[] = [];
    /** How often it was asked to start. */
    resumes = 0;
    private listeners: (() => void)[] = [];
    private origin = 0;
    private frozen = 0;
    constructor() {
      contexts.push(this);
    }
    get currentTime() {
      return this.state === "running" ? this.frozen + (performance.now() - this.origin) / 1000 : this.frozen;
    }
    addEventListener(_: string, run: () => void) {
      this.listeners.push(run);
    }
    change(state: string) {
      if (state === this.state) return;
      if (state === "running") this.origin = performance.now();
      else this.frozen = this.currentTime;
      this.state = state;
      this.listeners.forEach((run) => run());
    }
    async resume() {
      this.resumes += 1;
      if (wakes() > 0) await new Promise((resolve) => setTimeout(resolve, wakes()));
      if (allowed()) this.change("running");
    }
    async close() {
      this.change("closed");
    }
    async suspend() {
      this.change("suspended");
    }
    createGain() {
      const made = { ...node(), gain: param() };
      this.gains.push(made);
      return made;
    }
    createOscillator() {
      return { ...node(), frequency: param(), start() {}, stop() {} };
    }
    createBuffer(_: number, length: number, rate: number) {
      return { duration: length / rate, getChannelData: () => new Float32Array(length) };
    }
    createBufferSource() {
      return {
        ...node(),
        buffer: null,
        playbackRate: { value: 1 },
        onended: null as (() => void) | null,
        start: (when: number, offset: number, duration: number) => void started.push({ when, offset, duration }),
        stop: (when = 0) => void stopped.push(when),
      };
    }
  }
  return { FakeContext, started, stopped, cut, contexts };
}

describe("the engine", () => {
  let allowed = false;
  /** What the output needs to start, in milliseconds. */
  let wakes = 0;
  let fake: ReturnType<typeof fakeAudio>;
  let gestures: Record<string, (event: unknown) => void>;
  let page: { visibilityState: string; listeners: Record<string, () => void> };

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
    allowed = false;
    wakes = 0;
    gestures = {};
    fake = fakeAudio(() => allowed, () => wakes);
    page = { visibilityState: "visible", listeners: {} };
    vi.stubGlobal("window", {
      AudioContext: fake.FakeContext,
      addEventListener: (type: string, run: (event: unknown) => void) => void (gestures[type] = run),
      removeEventListener() {},
      localStorage: { getItem: () => null, setItem() {} },
    });
    vi.stubGlobal("document", {
      body: { dataset: {} },
      get visibilityState() {
        return page.visibilityState;
      },
      addEventListener: (type: string, run: () => void) => void (page.listeners[type] = run),
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const settle = () => vi.advanceTimersByTimeAsync(0);
  async function tap() {
    allowed = true;
    gestures.pointerup?.({});
    await settle();
  }

  it("schedules nothing before the first tap, and the tap does not set off what was missed", async () => {
    const { installAudio } = await import("../src/lib/audio-engine");
    const { sfx } = await import("../src/lib/sfx");
    installAudio(() => true);
    // The round opens by itself: the shuffle and the first card are asked for in silence.
    sfx.shuffle(performance.now());
    await vi.advanceTimersByTimeAsync(1000);
    sfx.deal(performance.now() + 200);
    await vi.advanceTimersByTimeAsync(2500);
    await tap();
    await vi.advanceTimersByTimeAsync(500);
    expect(fake.started).toEqual([]);
    // From here on every sound is on time.
    sfx.correct();
    expect(fake.started).toHaveLength(1);
    expect(fake.started[0].offset).toBe(0);
  });

  it("joins a shuffle in the middle when sound becomes possible during it", async () => {
    const { installAudio } = await import("../src/lib/audio-engine");
    const { sfx } = await import("../src/lib/sfx");
    installAudio(() => true);
    sfx.shuffle(performance.now());
    await vi.advanceTimersByTimeAsync(400);
    await tap();
    expect(fake.started).toHaveLength(1);
    expect(fake.started[0].offset).toBeGreaterThan(0.38);
    expect(fake.started[0].offset).toBeLessThan(0.45);
  });

  it("one gesture has one sound: what says more takes the place of the plain tap", async () => {
    const { installAudio } = await import("../src/lib/audio-engine");
    const { cue } = await import("../src/lib/sfx");
    installAudio(() => true);
    await tap();
    cue("tap");
    await vi.advanceTimersByTimeAsync(12);
    // The button opened a sheet: its sound is heard, the tap that had just begun is not.
    cue("open");
    expect(fake.started).toHaveLength(2);
    expect(fake.stopped).toHaveLength(1);
    // What says less is not added to it.
    expect(cue("toast")).toBeNull();
    expect(cue("soft")).toBeNull();
    expect(fake.started).toHaveLength(2);
    // The next gesture is a new one.
    await vi.advanceTimersByTimeAsync(400);
    cue("soft");
    expect(fake.started).toHaveLength(3);
    expect(fake.stopped).toHaveLength(1);
  });

  it("opens no output at all while every sound is off", async () => {
    const { installAudio } = await import("../src/lib/audio-engine");
    installAudio(() => false);
    await tap();
    expect(fake.contexts).toHaveLength(0);
  });

  it("goes quiet when the app is left, and nothing is finished later", async () => {
    const { audioRunning, installAudio, wakeAudio } = await import("../src/lib/audio-engine");
    const { sfx } = await import("../src/lib/sfx");
    installAudio(() => true);
    await tap();
    const playing = sfx.fanfare();
    page.visibilityState = "hidden";
    page.listeners.visibilitychange();
    await settle();
    expect(audioRunning()).toBe(false);
    await expect(playing?.done).resolves.toBe(true);
    page.visibilityState = "visible";
    page.listeners.visibilitychange();
    await settle();
    expect(audioRunning()).toBe(true);
    expect(fake.started).toHaveLength(1);
    wakeAudio();
  });

  it("comes back after a phone call: any gesture restarts an interrupted output", async () => {
    const { audioRunning, installAudio } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    await tap();
    fake.contexts[0].change("interrupted");
    expect(audioRunning()).toBe(false);
    await tap();
    expect(audioRunning()).toBe(true);
    expect(fake.contexts).toHaveLength(1);
  });

  it("switches the output off after a while without sounds, but not during a session", async () => {
    const { audioRunning, holdAudio, installAudio } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    await tap();
    const release = holdAudio();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(audioRunning()).toBe(true);
    release();
    await vi.advanceTimersByTimeAsync(100_000);
    expect(audioRunning()).toBe(false);
  });

  it("a sound that is called off before its moment is never heard", async () => {
    const { installAudio, playBuffer, toBuffer } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    await tap();
    const planned = playBuffer(toBuffer(new Float32Array(RATE)) as AudioBuffer, { at: performance.now() + 300, bus: "voice" });
    await vi.advanceTimersByTimeAsync(250);
    planned.stop(150);
    // At once: not after a fade in which it would have begun.
    expect(fake.stopped).toEqual([0]);
    expect(fake.cut).toEqual([performance.now()]);
    await expect(planned.done).resolves.toBe(false);
  });

  it("one that is being heard fades, in no more time than it has been heard", async () => {
    const { installAudio, playBuffer, toBuffer } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    await tap();
    const word = toBuffer(new Float32Array(RATE)) as AudioBuffer;
    for (const [heard, fade] of [[500, 150], [40, 40], [3, 15]]) {
      const from = fake.contexts[0].currentTime;
      const playing = playBuffer(word, { bus: "voice" });
      await vi.advanceTimersByTimeAsync(heard);
      playing.stop(150);
      expect((fake.stopped.at(-1) as number) - from).toBeCloseTo((heard + fade + 10) / 1000, 3);
      await vi.advanceTimersByTimeAsync(400);
      await expect(playing.done).resolves.toBe(true);
    }
  });

  it("the clock of the output stands still (an iPhone after a call): what was stopped does not come out when it goes on", async () => {
    const { installAudio, playBuffer, toBuffer } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    await tap();
    const still = fake.contexts[0].currentTime;
    Object.defineProperty(fake.contexts[0], "currentTime", { get: () => still });
    const playing = playBuffer(toBuffer(new Float32Array(RATE)) as AudioBuffer, { bus: "voice" });
    await vi.advanceTimersByTimeAsync(500);
    expect(fake.cut).toEqual([]);
    playing.stop(150);
    await vi.advanceTimersByTimeAsync(300);
    expect(fake.cut).toHaveLength(1);
    await expect(playing.done).resolves.toBe(true);
  });

  it("a word that was called off does not take the next one its voice (an iPhone on silent)", async () => {
    const audioSession = { type: "auto" };
    vi.stubGlobal("navigator", { audioSession });
    const { speakAloud } = await import("../src/lib/audio-engine");
    speakAloud(true);
    speakAloud(true);
    speakAloud(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(audioSession.type).toBe("playback");
    speakAloud(false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(audioSession.type).toBe("auto");
  });

  /** Recordings that need `ms` to arrive. */
  function recordings(ms: number, navigator: object = { userAgent: "Chrome", maxTouchPoints: 0 }) {
    class Offline {
      async decodeAudioData() {
        const samples = recording();
        return { duration: samples.length / RATE, sampleRate: RATE, numberOfChannels: 1, getChannelData: () => samples };
      }
    }
    Object.assign(window, { OfflineAudioContext: Offline });
    vi.stubGlobal("OfflineAudioContext", Offline);
    vi.stubGlobal("navigator", navigator);
    vi.stubGlobal("Audio", class {
      constructor() {
        throw new Error("the recording is played by the output");
      }
    });
    vi.stubGlobal("fetch", async () => {
      await new Promise((resolve) => setTimeout(resolve, ms));
      return new Response(new ArrayBuffer(8));
    });
  }
  const url = (word: string) => `https://upload.wikimedia.org/wikipedia/commons/a/a5/LL-Q5146_%28por%29-Somebody-${word}.wav`;

  describe("a recorded word is not heard over the next card", () => {
    it.each([["fr", "merci", "bonjour"], ["en", "please", "goodbye"], ["pt", "obrigado", "tchau"]] as const)("%s: a slow recording comes when its card has gone", async (lang, word, next) => {
      recordings(2500);
      const { installAudio } = await import("../src/lib/audio-engine");
      const { play, stopSpeaking } = await import("../src/lib/speech");
      installAudio(() => true);
      await tap();
      const said = play(url(word), word, lang, "word", { at: performance.now() + 310, auto: true });
      await vi.advanceTimersByTimeAsync(1200);
      stopSpeaking(150);
      await expect(said).resolves.toBe("played");
      await vi.advanceTimersByTimeAsync(8000);
      expect(fake.started).toEqual([]);
      // Its own card gets every word, also a slow one.
      void play(url(next), next, lang, "word", { at: performance.now() + 310, auto: true });
      await vi.advanceTimersByTimeAsync(3000);
      expect(fake.started).toHaveLength(1);
    });

    it("a word that is planned, or being said, goes with its card", async () => {
      recordings(5);
      const { installAudio } = await import("../src/lib/audio-engine");
      const { play, stopSpeaking } = await import("../src/lib/speech");
      installAudio(() => true);
      await tap();
      const onStart = vi.fn();
      void play(url("obrigado"), "obrigado", "pt", "word", { at: performance.now() + 310, auto: true, onStart });
      await vi.advanceTimersByTimeAsync(200);
      stopSpeaking(150);
      expect(fake.cut).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(3000);
      expect(onStart).not.toHaveBeenCalled();
      const said = play(url("obrigado"), "obrigado", "pt", "word", { at: performance.now() + 310, auto: true, onStart });
      await vi.advanceTimersByTimeAsync(600);
      expect(onStart).toHaveBeenCalledTimes(1);
      const clock = fake.contexts[0].currentTime;
      stopSpeaking(150);
      expect((fake.stopped.at(-1) as number) - clock).toBeCloseTo(0.16, 3);
      await vi.advanceTimersByTimeAsync(300);
      await expect(said).resolves.toBe("played");
    });
  });

  describe("no effect gets lost", () => {
    /** How loud the effects are now (1: as designed). */
    const level = () => {
      const [turnedDown, volume] = fake.contexts.at(-1)?.gains ?? [];
      return turnedDown.gain.value * volume.gain.value;
    };
    const IPHONE = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 27_2 like Mac OS X)", maxTouchPoints: 5 };
    /** The engine after the first tap, as the global script sets it up. */
    async function engine() {
      const audio = await import("../src/lib/audio-engine");
      const { sfx, cue } = await import("../src/lib/sfx");
      audio.installAudio(() => true);
      await tap();
      await vi.advanceTimersByTimeAsync(10);
      return { ...audio, sfx, cue };
    }
    async function look(state: "hidden" | "visible") {
      page.visibilityState = state;
      page.listeners.visibilitychange();
      await settle();
    }

    it("the app is left between an answer and its word: the effects do not stay turned down", async () => {
      recordings(5);
      const { sfx } = await engine();
      const { play } = await import("../src/lib/speech");
      void play(url("obrigado"), "obrigado", "pt", "word", { at: performance.now() + 310, auto: true });
      await vi.advanceTimersByTimeAsync(100);
      await look("hidden");
      await vi.advanceTimersByTimeAsync(2000);
      await look("visible");
      await vi.advanceTimersByTimeAsync(2000);
      sfx.correct();
      expect(fake.started).toHaveLength(2);
      expect(level()).toBe(1);
    });

    it("a call comes in the middle of a word: the first effect after it is not turned down either", async () => {
      recordings(5);
      const { audioRunning } = await engine();
      const { play } = await import("../src/lib/speech");
      void play(url("obrigado"), "obrigado", "pt", "word", { at: performance.now() + 310, auto: true });
      await vi.advanceTimersByTimeAsync(600);
      expect(level()).toBeCloseTo(0.3, 5);
      const [turnedDown] = fake.contexts[0].gains;
      const slopes = vi.spyOn(turnedDown.gain, "setTargetAtTime");
      fake.contexts[0].change("interrupted");
      await settle();
      expect(audioRunning()).toBe(false);
      // Set, not sloped: a slope would stand still with the output and be heard after the call.
      expect(slopes).not.toHaveBeenCalled();
      expect(level()).toBe(1);
    });

    it("they are turned down while a word is said, and only then", async () => {
      recordings(5);
      const { sfx } = await engine();
      const { play } = await import("../src/lib/speech");
      sfx.correct();
      void play(url("obrigado"), "obrigado", "pt", "word", { at: performance.now() + 310, auto: true });
      await vi.advanceTimersByTimeAsync(300);
      expect(level()).toBe(1);
      await vi.advanceTimersByTimeAsync(100);
      expect(level()).toBeCloseTo(0.3, 5);
      // (The pretend output never tells that a sound is over: the word goes with its card.)
      const { stopSpeaking } = await import("../src/lib/speech");
      stopSpeaking(150);
      await vi.advanceTimersByTimeAsync(300);
      expect(level()).toBe(1);
    });

    it("the device begins to talk when nobody waits for it any more: they are not turned down for good", async () => {
      const spoken: { onstart?: () => void }[] = [];
      const voice = { lang: "pt-BR", name: "Voice", localService: true };
      Object.assign(window, { speechSynthesis: { getVoices: () => [voice], addEventListener() {}, cancel() {}, speak: (u: object) => void spoken.push(u) } });
      vi.stubGlobal("SpeechSynthesisUtterance", class {
        constructor(public text: string) {}
      });
      vi.stubGlobal("navigator", { userAgent: "Chrome", maxTouchPoints: 0 });
      await engine();
      const { play } = await import("../src/lib/speech");
      const said = play("", "obrigado", "pt", "word", { auto: true });
      await vi.advanceTimersByTimeAsync(20_000);
      await expect(said).resolves.toBe("played");
      spoken[0].onstart?.();
      expect(level()).toBe(1);
    });

    it("an iPhone turns them down by itself while its own voice talks: not twice", async () => {
      const { duckEffects } = await engine();
      vi.stubGlobal("navigator", IPHONE);
      duckEffects(true);
      expect(level()).toBe(1);
      const over = duckEffects();
      expect(level()).toBeCloseTo(0.3, 5);
      over();
      vi.stubGlobal("navigator", { userAgent: "Android", maxTouchPoints: 5 });
      duckEffects(true);
      expect(level()).toBeCloseTo(0.3, 5);
    });

    it("the phone has stopped the output: it runs again before the next tap", async () => {
      const { audioRunning, sfx } = await engine();
      fake.contexts[0].change("interrupted");
      expect(audioRunning()).toBe(false);
      await vi.advanceTimersByTimeAsync(300);
      expect(audioRunning()).toBe(true);
      sfx.correct();
      expect(fake.started).toHaveLength(1);
      // Headphones are taken off: Safari only says "suspended".
      await tap();
      fake.contexts[0].change("suspended");
      await vi.advanceTimersByTimeAsync(300);
      expect(audioRunning()).toBe(true);
    });

    it("it is not allowed yet: it is tried a few times more, not for ever, and not behind the back of the person", async () => {
      const { audioRunning, holdAudio } = await engine();
      holdAudio();
      const [output] = fake.contexts;
      const asked = output.resumes;
      allowed = false;
      output.change("interrupted");
      await vi.advanceTimersByTimeAsync(1500);
      expect(audioRunning()).toBe(false);
      expect(output.resumes - asked).toBe(2);
      allowed = true;
      await vi.advanceTimersByTimeAsync(1000);
      expect(audioRunning()).toBe(true);
      allowed = false;
      output.change("interrupted");
      await vi.advanceTimersByTimeAsync(600_000);
      expect(output.resumes - asked).toBe(9);
      // The call is over: the phone gives the output back, but does not start it.
      allowed = true;
      output.change("suspended");
      await vi.advanceTimersByTimeAsync(300);
      expect(audioRunning()).toBe(true);
      allowed = false;
      // Out of sight nothing is started. In view again it is, and again after a moment if that was too soon.
      await look("hidden");
      const before = output.resumes;
      output.change("interrupted");
      await vi.advanceTimersByTimeAsync(60_000);
      expect(output.resumes).toBe(before);
      await look("visible");
      expect(audioRunning()).toBe(false);
      allowed = true;
      await vi.advanceTimersByTimeAsync(300);
      expect(audioRunning()).toBe(true);
    });

    it("the device talks: its voice is left alone, and the output is started as soon as it is done", async () => {
      const { audioRunning, deviceVoice } = await engine();
      const [output] = fake.contexts;
      deviceVoice(true);
      const asked = output.resumes;
      output.change("interrupted");
      await vi.advanceTimersByTimeAsync(3000);
      expect(output.resumes).toBe(asked);
      deviceVoice(false);
      await settle();
      expect(audioRunning()).toBe(true);
    });

    it("what came back by itself goes to sleep again when nobody needs it", async () => {
      const { audioRunning } = await engine();
      await vi.advanceTimersByTimeAsync(20_000);
      fake.contexts[0].change("interrupted");
      await vi.advanceTimersByTimeAsync(300);
      expect(audioRunning()).toBe(true);
      await vi.advanceTimersByTimeAsync(100_000);
      expect(audioRunning()).toBe(false);
    });

    it("the output needs a moment to wake up: a chime waits for it, a card that has landed does not", async () => {
      const { sfx, cue } = await engine();
      await look("hidden");
      allowed = false;
      await look("visible");
      allowed = true;
      wakes = 250;
      gestures.pointerup({});
      cue("tap");
      sfx.wrong();
      sfx.deal(performance.now());
      await vi.advanceTimersByTimeAsync(1000);
      expect(fake.started.map((s) => Math.round(s.duration * 1000))).toEqual([120, 620]);
    });

    it("but not for ever: a second later it would be a riddle", async () => {
      const { sfx, cue } = await engine();
      await look("hidden");
      wakes = 900;
      void look("visible");
      sfx.correct();
      cue("tap");
      await vi.advanceTimersByTimeAsync(3000);
      expect(fake.started).toEqual([]);
    });

    it("an output that does not start any more is replaced at a tap", async () => {
      const { audioRunning, sfx } = await engine();
      const [first] = fake.contexts;
      first.resume = async () => undefined;
      first.change("interrupted");
      await tap();
      await vi.advanceTimersByTimeAsync(2000);
      await tap();
      expect(fake.contexts).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(2000);
      await tap();
      expect(fake.contexts).toHaveLength(2);
      expect(first.state).toBe("closed");
      expect(audioRunning()).toBe(true);
      sfx.correct();
      expect(fake.started).toHaveLength(1);
    });

    it("it says that it runs, but its clock stands still: one tap is enough to start it anew", async () => {
      const { audioRunning } = await engine();
      const [output] = fake.contexts;
      const asked = output.resumes;
      // A clock that goes is left alone.
      gestures.pointerup({});
      await vi.advanceTimersByTimeAsync(1000);
      expect(output.resumes).toBe(asked);
      Object.defineProperty(output, "currentTime", { get: () => 7 });
      gestures.pointerup({});
      await vi.advanceTimersByTimeAsync(500);
      expect(output.resumes).toBe(asked + 1);
      expect(audioRunning()).toBe(true);
    });

    describe("an iPhone sets up its output anew whenever the kind of sound changes", () => {
      function iphone() {
        const changes: string[] = [];
        let type = "auto";
        const audioSession = {
          get type() {
            return type;
          },
          set type(next: string) {
            type = next;
            changes.push(`${next} ${Math.round(performance.now() - since)}`);
          },
        };
        let since = performance.now();
        recordings(5, { ...IPHONE, audioSession });
        return { changes, now: () => (since = performance.now()) };
      }

      it("so a game changes it once, not twice for every word, and not with the chime of the answer", async () => {
        const phone = iphone();
        const { holdAudio, sfx } = await engine();
        const { play, stopSpeaking } = await import("../src/lib/speech");
        const release = holdAudio();
        phone.now();
        for (const word of ["obrigado", "tchau", "sim"]) {
          sfx.correct();
          void play(url(word), word, "pt", "word", { at: performance.now() + 320, auto: true });
          await vi.advanceTimersByTimeAsync(2000);
          stopSpeaking(150);
          await vi.advanceTimersByTimeAsync(4000);
        }
        expect(phone.changes).toEqual(["playback 170"]);
        // After the game the side switch counts again.
        release();
        await vi.advanceTimersByTimeAsync(2000);
        expect(phone.changes).toEqual(["playback 170", "auto 19500"]);
      });

      it("outside a game the default comes back after the word, and a word that somebody taps is announced at once", async () => {
        const phone = iphone();
        await engine();
        const { play, stopSpeaking } = await import("../src/lib/speech");
        phone.now();
        void play(url("obrigado"), "obrigado", "pt");
        expect(phone.changes).toEqual(["playback 0"]);
        await vi.advanceTimersByTimeAsync(1000);
        stopSpeaking();
        await vi.advanceTimersByTimeAsync(3000);
        expect(phone.changes).toHaveLength(2);
        expect(phone.changes[1]).toMatch(/^auto/);
      });

      it("before the device talks it is the default: its voice would take the output away from a recording's", async () => {
        const phone = iphone();
        const { deviceVoice, holdAudio, speakAloud } = await engine();
        holdAudio();
        phone.now();
        speakAloud(true);
        speakAloud(false);
        await vi.advanceTimersByTimeAsync(3000);
        deviceVoice(true);
        await vi.advanceTimersByTimeAsync(800);
        deviceVoice(false);
        await vi.advanceTimersByTimeAsync(3000);
        expect(phone.changes).toEqual(["playback 0", "auto 3000"]);
      });

      it("the music of another app takes the output: the game goes on beside it and does not stop it", async () => {
        const phone = iphone();
        const { audioRunning, holdAudio, speakAloud } = await engine();
        holdAudio();
        phone.now();
        speakAloud(true);
        speakAloud(false);
        fake.contexts[0].change("interrupted");
        expect(phone.changes).toEqual(["playback 0", "auto 0"]);
        await vi.advanceTimersByTimeAsync(300);
        expect(audioRunning()).toBe(true);
      });
    });
  });

  it("starts a move a little ahead so that slow headphones and the picture agree", async () => {
    const { beat, installAudio } = await import("../src/lib/audio-engine");
    installAudio(() => true);
    expect(beat()).toBe(performance.now());
    await tap();
    const lead = beat() - performance.now();
    expect(lead).toBeGreaterThanOrEqual(20);
    expect(lead).toBeLessThanOrEqual(150);
  });
});

// ---------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------

/** A pretend recording: noise of the room, then a "word" (a vowel with a soft consonant before it). */
function recording({ before = 0.25, voice = 0.6, after = 0.3, level = 0.3, room = 0.0006, click = 0 } = {}) {
  const out = new Float32Array(Math.round((before + voice + after) * RATE));
  let seed = 7;
  const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE - before;
    out[i] = noise() * room;
    if (t >= 0 && t < 0.06) out[i] += noise() * level * 0.09;
    else if (t >= 0.06 && t < voice) out[i] += Math.sin(2 * Math.PI * 180 * t) * level * Math.min(1, (voice - t) / 0.05);
  }
  if (click > 0) for (let i = 0; i < 0.004 * RATE; i++) out[Math.round(0.03 * RATE) + i] = click * (1 - i / (0.004 * RATE));
  return out;
}
const rms = (s: Float32Array) => 20 * Math.log10(Math.sqrt(s.reduce((a, x) => a + x * x, 0) / s.length));

describe("trimming a recorded word", () => {
  it("cuts the silence but keeps the soft consonant and the end", () => {
    const cut = trimWord(recording(), RATE);
    expect(cut.from).toBeGreaterThan(0.17);
    expect(cut.from).toBeLessThan(0.25);
    expect(cut.to).toBeGreaterThan(0.85);
    expect(cut.to).toBeLessThan(1.05);
  });
  it("ignores a click of the microphone long before the word", () => {
    expect(trimWord(recording({ click: 0.25 }), RATE).from).toBeGreaterThan(0.15);
  });
  it("leaves a recording that starts on the voice whole", () => {
    const cut = trimWord(recording({ before: 0, after: 0 }), RATE);
    expect(cut.from).toBe(0);
    expect(cut.to).toBeCloseTo(0.6, 2);
  });
  it("brings quiet and loud speakers to the same level without clipping", () => {
    const levels = [0.02, 0.08, 0.3, 0.9].map((level) => {
      const s = recording({ level, room: level * 0.002 });
      const { gain, from, to } = trimWord(s, RATE);
      const voice = s.slice(Math.round((from + 0.15) * RATE), Math.round((to - 0.25) * RATE)).map((x) => x * gain);
      expect(peakOf(voice)).toBeLessThan(0.9);
      return rms(voice);
    });
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(3);
  });
  it("does not blow up on silence", () => {
    expect(trimWord(new Float32Array(RATE), RATE)).toEqual({ from: 0, to: 1, gain: 1 });
    expect(trimWord(new Float32Array(10), RATE).gain).toBe(1);
  });
});
