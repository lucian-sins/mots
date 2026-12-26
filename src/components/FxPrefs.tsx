import { useId, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import type { GameArticles } from "../lib/articles";
import { FX_DEFAULTS, type FxSettings, type MotionPref, readFx, writeFx } from "../lib/motion";
import { buzz, canVibrate, cue, sfx } from "../lib/sfx";

/** One line: what it does on the left, its switch on the right. The whole line is the target. */
function Switch({ name, hint, on, onChange }: { name: string; hint: string; on: boolean; onChange: (on: boolean) => void }) {
  const id = useId();
  return (
    <label class="toggle fx-line">
      <input
        type="checkbox"
        role="switch"
        checked={on}
        aria-labelledby={id}
        aria-describedby={`${id}-hint`}
        onChange={(e) => onChange((e.currentTarget as HTMLInputElement).checked)}
      />
      <span class="fx-line-text">
        <span id={id}>{name}</span>
        <span id={`${id}-hint`} class="fx-hint">{hint}</span>
      </span>
      <span class="toggle-track" aria-hidden="true"></span>
    </label>
  );
}

function Choice<T extends string>(props: { name: string; hint: string; value: T; options: [T, string][]; off?: boolean; onChange: (value: T) => void }) {
  const id = useId();
  return (
    <div class="fx-line fx-choice">
      <span class="fx-line-text">
        <span id={id}>{props.name}</span>
        <span id={`${id}-hint`} class="fx-hint">{props.hint}</span>
      </span>
      <div class="segmented" role="radiogroup" aria-labelledby={id} aria-describedby={`${id}-hint`}>
        {props.options.map(([value, label]) => (
          <label key={value} class="segmented-item">
            <input class="sr-only" type="radio" name={id} value={value} checked={props.value === value} disabled={props.off} onChange={() => props.onChange(value)} />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * "Sound and motion": how the app sounds and moves on this device. Every change is kept at once (in
 * the browser, no server) and answers with what it changes: a switch that turns the sounds on is heard.
 */
export default function FxPrefs({ labels: t, articles }: { labels: Dict["settings"]; /** They learn a language whose articles say the gender: le and la, o and a. */ articles: boolean }) {
  // Unknown until the browser says what is kept: until then the lines are there, but not to be seen.
  const [known, setKnown] = useState<FxSettings | null>(null);
  const [device, setDevice] = useState({ vibrates: false, calm: false });
  const step = useRef(-1);
  const volumeId = useId();
  useLayoutEffect(() => {
    setKnown(readFx());
    setDevice({ vibrates: canVibrate(), calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches });
  }, []);
  const fx = known ?? FX_DEFAULTS;
  const save = (patch: Partial<FxSettings>) => setKnown(writeFx(patch));
  const click = (on: boolean) => cue(on ? "on" : "off");

  /** The slider is heard as it moves, a note higher the louder it gets. */
  function volume(value: number) {
    save({ volume: value });
    const now = Math.round(value / 10);
    if (now === step.current) return;
    step.current = now;
    if (fx.sounds) sfx.tick(undefined, Math.floor(now / 2));
    else cue("select");
  }

  const motion = device.calm ? "reduced" : fx.motion;
  const articleHints: Record<GameArticles, string> = { show: t.fxArticlesShowHint, practice: t.fxArticlesPracticeHint, hide: t.fxArticlesHideHint };
  return (
    <div class={`fx-prefs ${known ? "is-known" : ""}`} data-sound="">
      <Switch
        name={t.fxSounds}
        hint={t.fxSoundsHint}
        on={fx.sounds}
        onChange={(on) => {
          save({ sounds: on });
          if (on) sfx.correct();
          else click(on);
        }}
      />
      <Switch
        name={t.fxUi}
        hint={t.fxUiHint}
        on={fx.ui}
        onChange={(on) => {
          // Off is heard before it is off.
          if (!on) click(on);
          save({ ui: on });
          if (on) click(on);
        }}
      />
      <div class={`fx-line fx-volume ${fx.sounds || fx.ui ? "" : "is-off"}`}>
        <label class="fx-line-text" for={volumeId}>{t.fxVolume}</label>
        <input
          id={volumeId}
          class="range"
          type="range"
          min={0}
          max={100}
          step={5}
          value={fx.volume}
          style={{ "--fill": `${fx.volume}%` }}
          disabled={!fx.sounds && !fx.ui}
          aria-valuetext={`${fx.volume}%`}
          onInput={(e) => volume(Number((e.currentTarget as HTMLInputElement).value))}
          onChange={() => fx.sounds && sfx.correct()}
        />
      </div>
      <Switch
        name={t.fxVoice}
        hint={t.fxVoiceHint}
        on={fx.voice}
        onChange={(on) => {
          save({ voice: on });
          click(on);
        }}
      />
      {device.vibrates && (
        <Switch
          name={t.fxHaptics}
          hint={t.fxHapticsHint}
          on={fx.haptics}
          onChange={(on) => {
            save({ haptics: on });
            click(on);
            buzz("right");
          }}
        />
      )}
      <Choice<MotionPref>
        name={t.fxMotion}
        hint={device.calm ? t.fxOsReduced : motion === "reduced" ? t.fxReducedHint : t.fxFullHint}
        value={motion}
        options={[["full", t.fxFull], ["reduced", t.fxReduced]]}
        off={device.calm}
        onChange={(value) => {
          save({ motion: value });
          cue("select");
        }}
      />
      {articles && (
        <Choice<GameArticles>
          name={t.fxArticles}
          hint={articleHints[fx.articles]}
          value={fx.articles}
          options={[["practice", t.fxArticlesPractice], ["show", t.fxArticlesShow], ["hide", t.fxArticlesHide]]}
          onChange={(value) => {
            save({ articles: value });
            cue("select");
          }}
        />
      )}
    </div>
  );
}
