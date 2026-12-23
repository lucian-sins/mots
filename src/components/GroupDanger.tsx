import { useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../i18n";
import { go } from "../lib/go";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { postJson } from "./ui/api";
import { toast } from "./ui/toast";

interface Props {
  groupId: string;
  name: string;
  isOwner: boolean;
  memberCount: number;
  deckCount: number;
  labels: { ui: Dict["ui"]; b: Dict["bulk"]["group"]; g: Dict["groups"] };
}

/**
 * Delete (owner) or leave (everyone else) the group. Without JavaScript the
 * button is a plain form post; with it, a confirm sheet states the consequence first.
 */
export default function GroupDanger({ groupId, name, isOwner, memberCount, deckCount, labels }: Props) {
  const { ui, b, g } = labels;
  const [open, setOpen] = useState(false);
  const action = isOwner ? "delete" : "leave";

  async function confirm() {
    try {
      await postJson(`/api/groups/${groupId}/${action}`, {}, b.failed);
      go(`/app/groups?notice=${isOwner ? "group-deleted" : "group-left"}`, { replace: true });
    } catch (error) {
      toast(error instanceof Error ? error.message : b.failed);
    }
  }

  return (
    <>
      <form method="post" action={`/api/groups/${groupId}/${action}`}>
        <button
          class="btn-ghost btn-sm btn-delete"
          type="submit"
          onClick={(event) => {
            event.preventDefault();
            setOpen(true);
          }}
        >
          {isOwner ? g.delete : g.leave}
        </button>
        {isOwner ? <p class="mt-2 text-xs text-ink-soft">{g.deleteHint}</p> : null}
      </form>
      <ConfirmSheet
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={() => void confirm()}
        title={fmt(isOwner ? b.deleteTitle : b.leaveTitle, { name })}
        consequence={
          isOwner ? (
            <>
              <p>{fmt(b.deleteBody, { members: plural(g.members, memberCount), decks: plural(g.decks, deckCount) })}</p>
              <p>{g.deleteHint}</p>
            </>
          ) : (
            <p>{b.leaveBody}</p>
          )
        }
        confirmLabel={isOwner ? g.delete : g.leave}
        labels={ui}
      />
    </>
  );
}
