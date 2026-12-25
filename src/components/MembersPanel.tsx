import { useState } from "preact/hooks";
import { plural, type Dict } from "../i18n";
import { avatarFor } from "../lib/avatar";
import type { MemberBulkResult } from "../lib/groups";
import { removalBlock } from "../lib/member-rules";
import AvatarSvg from "./AvatarSvg";
import { extraNickname } from "./teacher-ui";
import { ActionBar, type BarAction } from "./ui/ActionBar";
import { ConfirmSheet } from "./ui/ConfirmSheet";
import { SelectCheck } from "./ui/SelectCheck";
import { SelectionBar } from "./ui/SelectionBar";
import { postJson } from "./ui/api";
import { Icon } from "./ui/icons";
import { toast } from "./ui/toast";
import { useSelection } from "./ui/useSelection";

export interface PanelMember {
  userId: string;
  name: string;
  /** Real name; only filled when the viewer has teacher powers in this group. */
  fullName: string;
  avatar: string;
  role: "owner" | "moderator" | "member";
  level: string;
  teacher: boolean;
}

interface Props {
  groupId: string;
  me: string;
  myRole: "owner" | "moderator" | "member";
  members: PanelMember[];
  invites: string[];
  labels: { ui: Dict["ui"]; b: Dict["bulk"]["members"]; g: Dict["groups"] };
}

const member = (userId: string) => `m:${userId}`;
const invite = (email: string) => `i:${email}`;

/**
 * Personas tab: members, invite form and pending invitations. Owner and
 * moderators select people (never themselves or the owner; moderators only
 * the owner can remove) and remove them, or cancel invitations, after a confirm.
 */
export default function MembersPanel({ groupId, me, myRole, members: initial, invites: initialInvites, labels }: Props) {
  const { ui, b, g } = labels;
  const canManage = myRole !== "member";
  const [members, setMembers] = useState(initial);
  const [invites, setInvites] = useState(initialInvites);
  const [confirm, setConfirm] = useState<"remove" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);

  const removable = (m: PanelMember) => canManage && removalBlock(myRole, m.role, m.userId === me) === null;
  const ids = [...members.filter(removable).map((m) => member(m.userId)), ...(canManage ? invites.map(invite) : [])];
  const sel = useSelection({ ids, label: b.list });
  const pickedMembers = members.filter((m) => sel.isSelected(member(m.userId)));
  const pickedInvites = invites.filter((email) => sel.isSelected(invite(email)));

  async function send(op: "remove" | "cancel-invite", list: string[], gone: (done: Set<string>) => void, message: Dict["bulk"]["members"]["removed"]) {
    setBusy(true);
    try {
      const result = await postJson<MemberBulkResult>(`/api/groups/${groupId}/members-bulk`, { op, ids: list }, b.failed);
      if (result.done.length === 0) {
        toast(b.nothingDone);
        return;
      }
      gone(new Set(result.done));
      sel.clear();
      toast(plural(message, result.done.length));
    } catch (error) {
      toast(error instanceof Error ? error.message : b.failed);
    } finally {
      setBusy(false);
    }
  }

  const removeSelected = () =>
    send("remove", pickedMembers.map((m) => m.userId), (done) => setMembers((cur) => cur.filter((m) => !done.has(m.userId))), b.removed);
  const cancelSelected = () =>
    send("cancel-invite", pickedInvites, (done) => setInvites((cur) => cur.filter((email) => !done.has(email))), b.cancelled);

  const actions: BarAction[] = [
    {
      id: "cancel-invite",
      label: b.cancelInvite,
      icon: <Icon name="close" />,
      onSelect: () => setConfirm("cancel"),
      destructive: true,
      disabled: pickedInvites.length === 0 || busy,
    },
    {
      id: "remove",
      label: b.remove,
      icon: <Icon name="trash" />,
      onSelect: () => setConfirm("remove"),
      destructive: true,
      disabled: pickedMembers.length === 0 || busy,
    },
  ];

  const canSelect = ids.length > 0;
  const hasLockedModerators = myRole === "moderator" && members.some((m) => m.role === "moderator" && m.userId !== me);

  return (
    <section class="panel">
      {sel.active ? (
        <div class="card-select-bar">
          <SelectionBar count={sel.count} onExit={sel.clear} onSelectAll={sel.selectAll} allSelected={sel.allSelected} labels={ui} />
        </div>
      ) : null}
      <div class="flex items-center justify-between gap-3">
        <h2 class="font-display text-2xl">{g.tabsMembers}</h2>
        {canManage && canSelect && !sel.active ? (
          <button type="button" class="btn-quiet" data-sel-trigger onClick={() => sel.enter()}>
            {ui.select}
          </button>
        ) : null}
      </div>
      {sel.active ? (
        <p class="card-select-note mt-2">{hasLockedModerators ? `${b.noneRemovable} ${b.moderatorsNote}` : b.noneRemovable}</p>
      ) : null}

      <ul {...sel.containerProps} class={`mt-4 space-y-3 ${sel.containerProps.class}`}>
        {members.map((m) => {
          const selectable = removable(m);
          const rp = selectable ? sel.rowProps(member(m.userId)) : null;
          const full = m.fullName.trim();
          const main = full || m.name;
          const face = (
            <>
              <AvatarSvg config={avatarFor(m.avatar, m.userId)} size={36} title={m.name} class="avatar" />
              <span class="min-w-0 flex-1">
                <span class="member-name-line text-sm font-medium">
                  <span class="person-name min-w-0">
                    <span class="truncate">
                      {main}
                      {m.userId === me ? ` (${g.you})` : ""}
                    </span>
                    {extraNickname(full, m.name) ? <span class="person-nick">{m.name}</span> : null}
                  </span>
                  {m.teacher ? <span class="admin-badge is-role">{g.teacherBadge}</span> : null}
                </span>
                <span class="text-xs text-ink-soft">
                  {g.roles[m.role]}
                  {m.level ? ` · ${m.level}` : ""}
                </span>
              </span>
            </>
          );
          return (
            <li key={m.userId} {...(rp ?? {})} class={`member-row ${rp ? rp.class : sel.active ? "is-locked" : ""}`}>
              {sel.active && selectable ? <SelectCheck selected={sel.isSelected(member(m.userId))} selecting label="" onToggle={() => {}} /> : null}
              {sel.active ? face : <a class="person-link" href={`/app/people/${m.userId}?in=${groupId}`}>{face}</a>}
              {myRole === "owner" && m.userId !== me && m.role !== "owner" && !sel.active ? (
                <details class="member-menu sel-hide">
                  <summary class="btn-round" aria-label={ui.more} title={ui.more}><Icon name="more" size={20} /></summary>
                  <div class="member-menu-body">
                    <form method="post" action={`/api/groups/${groupId}/member`}>
                      <input type="hidden" name="memberId" value={m.userId} />
                      <input type="hidden" name="op" value={m.role === "moderator" ? "member" : "moderator"} />
                      <button type="submit">{m.role === "moderator" ? g.makeMember : g.makeModerator}</button>
                    </form>
                    <form method="post" action={`/api/groups/${groupId}/member`}>
                      <input type="hidden" name="memberId" value={m.userId} />
                      <input type="hidden" name="op" value="owner" />
                      <button type="submit">{g.makeOwner}</button>
                    </form>
                  </div>
                </details>
              ) : null}
            </li>
          );
        })}
      </ul>

      {canManage ? (
        <form method="post" action={`/api/groups/${groupId}/invite`} class="mt-6 border-t border-line pt-5">
          <label class="block text-sm font-medium">
            {g.inviteLabel}
            <span class="mt-1.5 flex gap-2">
              <input class="input" type="email" name="email" required placeholder={g.emailPlaceholder} />
              <button class="btn-primary btn-sm" type="submit">{g.invite}</button>
            </span>
          </label>
          <p class="mt-2 text-xs text-ink-soft">{g.inviteHint}</p>
        </form>
      ) : null}

      {canManage && invites.length > 0 ? (
        <div class="mt-5">
          <h3 class="text-sm font-semibold">{g.pending}</h3>
          <ul class="mt-2 space-y-2 text-sm">
            {invites.map((email) => {
              const rp = sel.rowProps(invite(email));
              return (
                <li key={email} {...rp} class={`member-row ${rp.class}`}>
                  {sel.active ? <SelectCheck selected={sel.isSelected(invite(email))} selecting label="" onToggle={() => {}} /> : null}
                  <span class="truncate text-ink-soft">{email}</span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}

      {sel.active ? <ActionBar actions={actions} labels={ui} /> : null}

      <ConfirmSheet
        open={confirm === "remove"}
        onClose={() => setConfirm(null)}
        onConfirm={() => void removeSelected()}
        title={plural(b.removeTitle, pickedMembers.length)}
        consequence={<p>{b.removeBody}</p>}
        confirmLabel={plural(b.removeConfirm, pickedMembers.length)}
        labels={ui}
      />
      <ConfirmSheet
        open={confirm === "cancel"}
        onClose={() => setConfirm(null)}
        onConfirm={() => void cancelSelected()}
        title={plural(b.cancelTitle, pickedInvites.length)}
        consequence={<p>{b.cancelBody}</p>}
        confirmLabel={plural(b.cancelConfirm, pickedInvites.length)}
        labels={ui}
      />
    </section>
  );
}
