import { useState } from "preact/hooks";
import { avatarFor } from "../lib/avatar";
import { refresh } from "../lib/go";
import type { Ask } from "../lib/shared-streaks";
import AvatarSvg from "./AvatarSvg";
import type { StreakLabels } from "./StreakStrip";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";

/** With many invitations (a teacher may get one from every student) only some at a time. */
const AT_ONCE = 3;

/** Invitations to a shared streak, with the answer next to each. A "no" is not told to whoever asked. */
export default function StreakAsks({ asks: initial, labels: l }: { asks: Ask[]; labels: StreakLabels }) {
  const [asks, setAsks] = useState(initial);
  const [busy, setBusy] = useState(false);

  async function answer(key: string, op: "accept" | "decline") {
    setBusy(true);
    try {
      await postJson(`/api/people/${key}`, { op }, l.p.failed);
      if (op === "decline") return setAsks((now) => now.filter((ask) => ask.key !== key));
      toast(l.p.begun);
      refresh();
    } catch (problem) {
      toast(problem instanceof Error ? problem.message : l.p.failed);
    } finally {
      setBusy(false);
    }
  }

  if (asks.length === 0) return null;
  return (
    <ul class="pair-asks">
      {asks.slice(0, AT_ONCE).map(({ key, name, face }) => (
        <li key={key}>
          <a href={`/app/people/${key}`}>
            <AvatarSvg config={avatarFor(face, key)} size={40} decorative class="avatar" />
            <span><strong>{name || l.someone}</strong> {l.p.asks}</span>
          </a>
          <button type="button" class="btn-primary btn-sm" disabled={busy} onClick={() => void answer(key, "accept")}>{l.p.accept}</button>
          <button type="button" class="btn-round" aria-label={l.p.decline} title={l.p.decline} disabled={busy} onClick={() => void answer(key, "decline")}><Icon name="close" size={20} /></button>
        </li>
      ))}
    </ul>
  );
}
