import { Icon } from "./ui/icons";

/** "Falso amigo": what the word is not, however much it looks like it. */
export function FalseFriend({ note, label, class: cls = "" }: { note: string; label: string; class?: string }) {
  return (
    <div class={`false-friend ${cls}`.trim()}>
      <Icon name="warning" size={19} />
      <p>
        <strong>{label}</strong> {note}
      </p>
    </div>
  );
}
