import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { type MotionPref, readFx, writeFx } from "../lib/motion";
import { sfx } from "../lib/sfx";

/** Per-device game effects: sounds on/off and animations full/reduced (kept in localStorage, no server round trip). */
export default function FxPrefs({ labels }: { labels: Dict["settings"] }) {
  const [sounds, setSounds] = useState(true);
  const [motion, setMotion] = useState<MotionPref>("full");
  const [os, setOs] = useState(false);
  useEffect(() => {
    const saved = readFx();
    setSounds(saved.sounds);
    setMotion(saved.motion);
    setOs(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  return (
    <fieldset class="mt-6 space-y-3 border-t border-line pt-4">
      <legend class="text-sm font-semibold">{labels.fxTitle}</legend>
      <label class="flex items-center gap-2 text-sm font-medium">
        <input
          class="h-4 w-4 accent-[#c4553d]"
          type="checkbox"
          checked={sounds}
          onChange={(e) => {
            const on = (e.currentTarget as HTMLInputElement).checked;
            setSounds(on);
            writeFx({ sounds: on });
            if (on) sfx.correct();
          }}
        />
        {labels.fxSounds}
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
    </fieldset>
  );
}
