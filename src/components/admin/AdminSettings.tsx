import { useState } from "preact/hooks";
import { fmt, type Dict, type Locale } from "../../i18n";
import { MAX_ANNOUNCEMENT_CHARS, MAX_TTS_MONTHLY_CHARS } from "../../lib/app-settings-limits";
import { toast } from "../ui/toast";
import { postAdmin } from "./post";

export interface SettingsValues {
  signupsOpen: boolean;
  announcement: string;
  ttsEnabled: boolean;
  ttsMonthlyChars: number;
}

interface Props {
  settings: SettingsValues;
  /** Characters of new voice clips already synthesised this calendar month. */
  ttsUsed: number;
  /** An Azure key and region are set on the server. */
  ttsConfigured: boolean;
  mailConfigured: boolean;
  locale: Locale;
  labels: Dict["admin"]["settings"];
  networkError: string;
}

/** "Ajustes": the four runtime settings, saved together. */
export default function AdminSettings({ settings, ttsUsed: initialUsed, ttsConfigured, mailConfigured, locale, labels, networkError }: Props) {
  const number = new Intl.NumberFormat(locale === "es" ? "es-ES" : "en-GB");
  const [signupsOpen, setSignupsOpen] = useState(settings.signupsOpen);
  const [announcement, setAnnouncement] = useState(settings.announcement);
  const [ttsEnabled, setTtsEnabled] = useState(settings.ttsEnabled);
  const [cap, setCap] = useState(String(settings.ttsMonthlyChars));
  const [used, setUsed] = useState(initialUsed);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const capNumber = Number(cap);
  const capValid = cap.trim() !== "" && Number.isInteger(capNumber) && capNumber >= 0 && capNumber <= MAX_TTS_MONTHLY_CHARS;

  async function save(event: Event) {
    event.preventDefault();
    if (busy || !capValid) return;
    setBusy(true);
    setError("");
    const result = await postAdmin<{ ttsUsed: number }>(
      "/api/admin/settings",
      { signupsOpen, announcement, ttsEnabled, ttsMonthlyChars: capNumber },
      networkError,
    );
    setBusy(false);
    if (!result.ok) return setError(result.error);
    setUsed(result.data.ttsUsed);
    toast(labels.saved);
  }

  const choice = (name: string, on: boolean, set: (v: boolean) => void, yes: string, no: string) => (
    <div class="segmented admin-choice" role="radiogroup">
      {[
        [true, yes],
        [false, no],
      ].map(([v, text]) => (
        <label key={String(v)} class="segmented-item">
          <input
            type="radio"
            class="sr-only"
            name={name}
            checked={on === v}
            onChange={() => set(v as boolean)}
            value={String(v)}
          />
          {text as string}
        </label>
      ))}
    </div>
  );

  return (
    <form class="admin-pane admin-settings" onSubmit={save}>
      <fieldset class="admin-field">
        <legend class="admin-label">{labels.signupsLabel}</legend>
        {choice("signups", signupsOpen, setSignupsOpen, labels.signupsOpen, labels.signupsClosed)}
        <p class="admin-hint">{labels.signupsHint}</p>
      </fieldset>

      <div class="admin-field">
        <label for="admin-announcement" class="admin-label">
          {labels.announcementLabel}
        </label>
        <textarea
          id="admin-announcement"
          class="input admin-textarea"
          rows={2}
          maxLength={MAX_ANNOUNCEMENT_CHARS}
          value={announcement}
          placeholder={labels.announcementPlaceholder}
          aria-describedby="admin-announcement-hint"
          onInput={(event) => setAnnouncement((event.target as HTMLTextAreaElement).value)}
        />
        <p id="admin-announcement-hint" class="admin-hint">
          {labels.announcementHint} ({announcement.length}/{MAX_ANNOUNCEMENT_CHARS})
        </p>
      </div>

      <fieldset class="admin-field">
        <legend class="admin-label">{labels.ttsLabel}</legend>
        {choice("tts", ttsEnabled, setTtsEnabled, labels.ttsOn, labels.ttsOff)}
        <p class="admin-hint">{labels.ttsHint}</p>
        <p class="admin-hint" data-tts-configured={ttsConfigured ? "yes" : "no"}>
          {ttsConfigured ? labels.ttsStatusOn : labels.ttsStatusOff}
        </p>
        <p class="admin-hint" data-mail-configured={mailConfigured ? "yes" : "no"}>
          {mailConfigured ? labels.mailStatusOn : labels.mailStatusOff}
        </p>
      </fieldset>

      <div class="admin-field">
        <label for="admin-cap" class="admin-label">
          {labels.capLabel}
        </label>
        <input
          id="admin-cap"
          class="input"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_TTS_MONTHLY_CHARS}
          step={1000}
          value={cap}
          aria-invalid={!capValid}
          aria-describedby="admin-cap-hint"
          onInput={(event) => setCap((event.target as HTMLInputElement).value)}
        />
        <p id="admin-cap-hint" class="admin-hint">
          <strong>
            {fmt(capValid ? labels.usage : labels.usageOnly, { used: number.format(used), cap: number.format(capNumber) })}
          </strong>
          {" · "}
          {labels.capHint}
        </p>
      </div>

      {error ? (
        <p class="admin-error" role="alert">
          {error}
        </p>
      ) : null}
      <button type="submit" class="btn-primary" disabled={busy || !capValid}>
        {labels.save}
      </button>
    </form>
  );
}
