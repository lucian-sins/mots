import { useEffect, useState } from "preact/hooks";
import type { Dict } from "../i18n";
import { go } from "../lib/go";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { postJson } from "./ui/api";
import { toast } from "./ui/toast";

interface Props {
  groupId: string;
  labels: { title: string; body: string; confirm: string; failed: string; ui: Dict["ui"] };
}

/**
 * Asks before an announcement is deleted. One for the whole page: it stops the form of whichever
 * announcement was chosen (GroupAnnouncement.astro) and shows its text. Without JavaScript that
 * form is sent as it is.
 */
export default function AnnouncementDelete({ groupId, labels }: Props) {
  const [open, setOpen] = useState(false);
  // Kept while the sheet closes, so its text does not vanish first.
  const [chosen, setChosen] = useState({ id: "", text: "" });

  useEffect(() => {
    const ask = (event: SubmitEvent) => {
      const form = event.target as HTMLFormElement;
      if (!form.matches("form[data-announcement-delete]")) return;
      event.preventDefault();
      setChosen({
        id: String(new FormData(form).get("id") ?? ""),
        text: form.closest(".announcement-card")?.querySelector(".announcement-body")?.textContent?.trim() ?? "",
      });
      setOpen(true);
    };
    document.addEventListener("submit", ask, true);
    return () => document.removeEventListener("submit", ask, true);
  }, []);

  async function confirm() {
    try {
      await postJson(`/api/groups/${groupId}/announcement-delete`, { id: chosen.id }, labels.failed);
      go(`/app/groups/${groupId}?notice=announcement-deleted`, { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : labels.failed);
    }
  }

  return (
    <ConfirmSheet
      open={open}
      onClose={() => setOpen(false)}
      onConfirm={() => void confirm()}
      title={labels.title}
      consequence={
        <>
          <blockquote class="announcement-quote">{chosen.text}</blockquote>
          <p>{labels.body}</p>
        </>
      }
      confirmLabel={labels.confirm}
      labels={labels.ui}
    />
  );
}
