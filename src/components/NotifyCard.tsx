import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { cardClosed, currentWay, onInstallChange } from "../lib/install";
import { NOTIFY_CARD_COOKIE, notifyCardClosed, pushState, setCookie, turnOn } from "../lib/push-device";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";

/**
 * Offered on the home page to somebody who has studied today: a "no" to the browser's question is for
 * good, so it is only asked after a yes here. One card at a time: the one about installing goes first.
 */
export default function NotifyCard({ labels, closeLabel }: { labels: Dict["push"]; closeLabel: string }) {
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const update = () => setShown(pushState() === "off" && !notifyCardClosed() && (currentWay() === "none" || cardClosed()));
    update();
    return onInstallChange(update);
  }, []);
  if (!shown) return null;

  function hide() {
    setCookie(NOTIFY_CARD_COOKIE, "off");
    setShown(false);
  }
  async function start() {
    setBusy(true);
    const state = await turnOn();
    setBusy(false);
    toast(state === "on" ? labels.cardDone : state === "denied" ? labels.denied : labels.failed);
    if (state === "on" || state === "denied") hide();
  }
  return (
    <section class="install-card" aria-label={labels.cardTitle}>
      <span class="install-step-icon"><Icon name="bell" /></span>
      <p><strong>{labels.cardTitle}</strong><span>{labels.cardSub}</span></p>
      <button type="button" class="btn-ghost btn-sm" disabled={busy} onClick={() => void start()}>{labels.cardYes}</button>
      <button type="button" class="class-task-hide" aria-label={closeLabel} onClick={hide}><Icon name="close" size={20} /></button>
    </section>
  );
}
