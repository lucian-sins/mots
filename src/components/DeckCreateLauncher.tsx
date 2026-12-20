import { useState } from "preact/hooks";
import { Sheet } from "./ui/Sheet";

interface Props {
  labels: {
    open: string;
    title: string;
    name: string;
    namePlaceholder: string;
    direction: string;
    articles: string;
    create: string;
    close: string;
  };
  articleOptions: { value: string; label: string }[];
  /** "ghost" = the + Nuevo button; "primary" = the empty-state call to action. */
  variant?: "ghost" | "primary";
}

/**
 * Temporary entry point for the existing new-deck form (the same POST /api/decks
 * fields as before), collapsed behind a button in a sheet. T3b replaces it with
 * the real NewDeckSheet (identity picker, flag tiles).
 */
export default function DeckCreateLauncher({ labels, articleOptions, variant = "ghost" }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        class={variant === "primary" ? "btn-primary" : "btn-ghost btn-plus"}
        onClick={() => setOpen(true)}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" aria-hidden="true" class="nav-icon">
          <path d="M12 5v14M5 12h14" />
        </svg>
        {labels.open}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title={labels.title} closeLabel={labels.close}>
        <form method="post" action="/api/decks" class="sheet-form">
          <label class="block text-sm font-medium">
            {labels.name}
            <input class="input mt-1.5" name="name" required maxlength={80} placeholder={labels.namePlaceholder} data-autofocus />
          </label>
          <label class="block text-sm font-medium">
            {labels.direction}
            <select class="input mt-1.5" name="mode">
              <option value="fres">Français → Español</option>
              <option value="esfr">Español → Français</option>
            </select>
          </label>
          <label class="block text-sm font-medium">
            {labels.articles}
            <select class="input mt-1.5" name="articleMode">
              {articleOptions.map((o) => (
                <option key={o.value} value={o.value} selected={o.value === "definite"}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
          <button class="btn-primary" type="submit">{labels.create}</button>
        </form>
      </Sheet>
    </>
  );
}
