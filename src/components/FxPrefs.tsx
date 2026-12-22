import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import type { GameArticles } from "../lib/articles";
import { type MotionPref, readFx, writeFx } from "../lib/motion";
import { sfx } from "../lib/sfx";

/** Per-device game effects: sounds on/off and animations full/reduced (kept in localStorage, no server round trip). */
export default function FxPrefs({ labels }: { labels: Dict["settings"] }) {
  const [sounds, setSounds] = useState(true);
  const [motion, setMotion] = useState<MotionPref>("full");
  const [articles, setArticles] = useState<GameArticles>("show");
  const [os, setOs] = useState(false);
  useEffect(() => {
    const saved = readFx();
    setSounds(saved.sounds);
    setMotion(saved.motion);
    setArticles(saved.articles);
    setOs(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <fieldset class="mt-6 space-y-3 border-t border-line pt-4">
      <legend class="text-sm font-semibold">{labels.fxTitle}</legend>
      <label class="toggle">
        <input
          type="checkbox"
          role="switch"
          checked={sounds}
          onChange={(e) => {
            const on = (e.currentTarget as HTMLInputElement).checked;
            setSounds(on);
            writeFx({ sounds: on });
            if (on) sfx.correct();
          }}
        />
        <span class="toggle-track" aria-hidden="true"></span>
        <span>{labels.fxSounds}</span>
      </label>
      <label class="block max-w-xs text-sm font-medium">
        {labels.fxMotion}
        <select
          class="input mt-1.5"
          value={os ? "reduced" : motion}
          disabled={os}
          onChange={(e) => {
            const value = (e.currentTarget as HTMLSelectElement).value === "reduced" ? "reduced" : "full";
            setMotion(value);
            writeFx({ motion: value });
          }}
        >
          <option value="full">{labels.fxFull}</option>
          <option value="reduced">{labels.fxReduced}</option>
        </select>
      </label>
      {os && <p class="text-xs text-ink-soft">{labels.fxOsReduced}</p>}
      <label class="block max-w-xs text-sm font-medium">
        {labels.fxArticles}
        <select
          class="input mt-1.5"
          value={articles}
          aria-describedby="fx-articles-hint"
          onChange={(e) => {
            const raw = (e.currentTarget as HTMLSelectElement).value;
            const value: GameArticles = raw === "practice" || raw === "hide" ? raw : "show";
            setArticles(value);
            writeFx({ articles: value });
          }}
        >
          <option value="show">{labels.fxArticlesShow}</option>
          <option value="practice">{labels.fxArticlesPractice}</option>
          <option value="hide">{labels.fxArticlesHide}</option>
        </select>
        <span id="fx-articles-hint" class="mt-1 block text-xs font-normal text-ink-soft">
          {articles === "practice" ? labels.fxArticlesPracticeHint : articles === "hide" ? labels.fxArticlesHideHint : labels.fxArticlesShowHint}
        </span>
      </label>
    </fieldset>
  );
}
