import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import type { PushPrefs } from "../lib/notify";
import { pushState, turnOff, turnOn, type PushState } from "../lib/push-device";
import { Toggle } from "./teacher/fields";

interface Props {
  prefs: PushPrefs;
  hours: number[];
  /** "Send me a test one": for the admin only (the server checks it too). */
  canCheck: boolean;
  labels: Dict["push"];
}

const send = async (body: object) => {
  try {
    return (await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).ok;
  } catch {
    return false;
  }
};

/** "Notificaciones": on or off on this device, and what the account wants to hear about. Kept at once. */
export default function NotifyPrefs({ prefs: initial, hours, canCheck, labels }: Props) {
  const [state, setState] = useState<PushState | null>(null);
  const [prefs, setPrefs] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => setState(pushState()), []);

  async function save(patch: Partial<PushPrefs>) {
    const before = prefs;
    setPrefs({ ...prefs, ...patch });
    setMessage("");
    if (!(await send({ op: "prefs", ...patch }))) {
      setPrefs(before);
      setMessage(labels.failed);
    }
  }
  async function on() {
    setBusy(true);
    setMessage("");
    const next = await turnOn();
    setBusy(false);
    if (next === "failed") setMessage(labels.failed);
    else setState(next);
  }
  async function off() {
    setBusy(true);
    await turnOff();
    setBusy(false);
    setMessage("");
    setState(pushState());
  }
  async function check() {
    setBusy(true);
    setMessage(labels.checking);
    let sent = await send({ op: "check" });
    // A browser that has just been added may need some seconds before it can be reached.
    for (let i = 0; i < 2 && !sent; i++) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      sent = await send({ op: "check" });
    }
    setMessage(sent ? labels.checkSent : labels.failed);
    setBusy(false);
  }

  if (state === null) return <div class="min-h-24"></div>;
  if (state === "unsupported") return <p class="mt-3">{labels.unsupported}</p>;
  if (state === "install") return <p class="mt-3">{labels.installFirst} <a href="/app/me">{labels.installLink}</a></p>;
  if (state === "denied") return <p class="mt-3">{labels.denied}</p>;
  return (
    <div class="mt-4 grid justify-items-start gap-4" data-notify={state}>
      {state === "off" ? (
        <button type="button" class="btn-primary btn-sm" disabled={busy} onClick={() => void on()}>{labels.turnOn}</button>
      ) : (
        <>
          <Toggle label={labels.prefClasses} checked={prefs.classes} onChange={(classes) => void save({ classes })} />
          <Toggle label={labels.prefLive} checked={prefs.live} onChange={(live) => void save({ live })} />
          <Toggle label={labels.prefPeople} checked={prefs.people} onChange={(people) => void save({ people })} />
          <Toggle label={labels.prefDaily} checked={prefs.daily} onChange={(daily) => void save({ daily })} />
          {prefs.daily && (
            <label class="block text-sm font-medium">
              {labels.hour}
              <select class="input mt-1.5" value={prefs.hour} onChange={(e) => void save({ hour: Number((e.currentTarget as HTMLSelectElement).value) })}>
                {hours.map((hour) => <option key={hour} value={hour}>{`${hour}:00`}</option>)}
              </select>
            </label>
          )}
          <div class="flex flex-wrap gap-2">
            {canCheck && <button type="button" class="btn-ghost btn-sm" disabled={busy} onClick={() => void check()}>{labels.check}</button>}
            <button type="button" class="btn-ghost btn-sm" disabled={busy} onClick={() => void off()}>{labels.turnOff}</button>
          </div>
        </>
      )}
      {message && <p class="text-sm" role="status">{message}</p>}
    </div>
  );
}
