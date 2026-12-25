import { useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";

/** Told once: the people of one's classes and groups can open one's profile, and what is on it (lib/people.ts). */
export default function PeopleTold({ me, open, labels: p, closeLabel }: { me: string; open: boolean; labels: Dict["people"]; closeLabel: string }) {
  const [shown, setShown] = useState(true);
  if (!shown) return null;
  function hide() {
    setShown(false);
    postJson("/api/people", { op: "told" }, "", true).catch(() => undefined);
  }
  return (
    <section class="install-card people-told" aria-label={p.toldTitle}>
      <span class="install-step-icon"><Icon name="info" /></span>
      <p><strong>{p.toldTitle}</strong><span>{open ? p.toldOpen : p.toldHidden}</span></p>
      <a class="btn-ghost btn-sm" href={`/app/people/${me}`}>{p.toldSee}</a>
      <button type="button" class="class-task-hide" aria-label={closeLabel} onClick={hide}><Icon name="close" size={20} /></button>
    </section>
  );
}
