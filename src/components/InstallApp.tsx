import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { askInstall, cardClosed, closeCard, currentWay, onInstallChange, type InstallWay } from "../lib/install";
import { Icon } from "./ui/icons";
import { Sheet } from "./ui/Sheet";

interface Props {
  /** A line of the "Tú" list, or the card of the home page (which can be closed for good). */
  as: "row" | "card";
  labels: Dict["install"];
  closeLabel: string;
}

/** "Instalar Mots": nothing at all when it is installed or this browser cannot do it. */
export default function InstallApp({ as, labels, closeLabel }: Props) {
  const [way, setWay] = useState<InstallWay>("none");
  const [closed, setClosed] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setClosed(as === "card" && cardClosed());
    const update = () => setWay(currentWay());
    update();
    return onInstallChange(update);
  }, []);

  if (way === "none" || closed) return null;

  function hide() {
    closeCard();
    setClosed(true);
  }

  const start = async () => {
    if (way !== "prompt") return setOpen(true);
    if (await askInstall()) closeCard();
  };

  const steps =
    way === "ios"
      ? [{ icon: "share" as const, text: labels.iosShare }, { icon: "add" as const, text: labels.iosAdd }]
      : [{ icon: "more" as const, text: labels.menuOpen }, { icon: "add" as const, text: labels.menuAdd }];
  const sheet = way !== "prompt" && (
    <Sheet open={open} onClose={() => setOpen(false)} title={labels.title} closeLabel={closeLabel}>
      <ol class="install-steps">
        {steps.map((step, i) => (
          <li key={i}>
            <span class="install-step-icon"><Icon name={step.icon} size={28} /></span>
            <span><strong>{i + 1}.</strong> {step.text}</span>
          </li>
        ))}
      </ol>
      {way === "ios" && <p class="mt-4 text-sm text-ink-soft">{labels.iosHint}</p>}
    </Sheet>
  );

  if (as === "row") {
    return (
      <li>
        <button type="button" class="me-row" onClick={() => void start()}>
          <span class="me-row-icon"><Icon name="download" size={22} /></span>
          <span class="me-row-label">{labels.title}</span>
        </button>
        {sheet}
      </li>
    );
  }
  return (
    <section class="install-card" aria-label={labels.title}>
      <img src="/icon-192.png" alt="" width={44} height={44} />
      <p><strong>{labels.title}</strong><span>{labels.sub}</span></p>
      <button type="button" class="btn-ghost btn-sm" onClick={() => void start()}>{labels.button}</button>
      <button type="button" class="class-task-hide" aria-label={closeLabel} onClick={hide}><Icon name="close" size={20} /></button>
      {sheet}
    </section>
  );
}
