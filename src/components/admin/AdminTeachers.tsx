import { useState } from "preact/hooks";
import { fmt, plural, type Dict } from "../../i18n";
import type { AdminGroup, AdminTeacherGroups } from "../../lib/admin";
import { toast } from "../ui/toast";
import { emojiPrefix } from "../../lib/deck-icons";
import { postAdmin } from "./post";

interface Props {
  groups: AdminGroup[];
  teachers: AdminTeacherGroups[];
  labels: Dict["admin"]["teachers"];
  networkError: string;
}

type GroupRole = "owner" | "moderator";
type GroupsResponse = { email: string; groupId: string; role: GroupRole | "member" | "" };

const teacherName = (teacher: AdminTeacherGroups) => teacher.displayName.trim() || teacher.email;
const groupOption = (group: AdminGroup, labels: Props["labels"]) => {
  return `${emojiPrefix(group.emoji)}${group.name} · ${plural(labels.members, group.memberCount)}`;
};

/** "Profesores y grupos": each teacher's powers and a form to assign them to a group. */
export default function AdminTeachers({ groups, teachers: initial, labels, networkError }: Props) {
  const [teachers, setTeachers] = useState<AdminTeacherGroups[]>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const groupById = new Map(groups.map((group) => [group.id, group]));

  function updateTeacher(email: string, change: (teacher: AdminTeacherGroups) => AdminTeacherGroups) {
    setTeachers((current) => current.map((teacher) => (teacher.email === email ? change(teacher) : teacher)));
  }

  async function unassign(teacher: AdminTeacherGroups, group: AdminTeacherGroups["groups"][number]) {
    if (busy) return;
    const key = `unassign:${teacher.email}:${group.id}`;
    setBusy(key);
    setError("");
    const result = await postAdmin<GroupsResponse>(
      "/api/admin/groups",
      { op: "unassign-group", email: teacher.email, groupId: group.id },
      networkError,
    );
    setBusy(null);
    if (!result.ok) return setError(result.error);
    const role = result.data.role;
    updateTeacher(teacher.email, (current) => ({
      ...current,
      groups:
        role === "owner" || role === "moderator"
          ? current.groups.map((entry) => (entry.id === group.id ? { ...entry, role } : entry))
          : current.groups.filter((entry) => entry.id !== group.id),
    }));
    toast(fmt(labels.unassignedDone, { name: teacherName(teacher), group: group.name }));
  }

  async function assign(event: Event, teacher: AdminTeacherGroups) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget as HTMLFormElement;
    const select = form.elements.namedItem("groupId");
    const groupId = select instanceof HTMLSelectElement ? select.value : "";
    if (!groupId) return;
    setBusy(`assign:${teacher.email}:${groupId}`);
    setError("");
    const result = await postAdmin<GroupsResponse>(
      "/api/admin/groups",
      { op: "assign-group", email: teacher.email, groupId },
      networkError,
    );
    setBusy(null);
    if (!result.ok) return setError(result.error);
    const role: GroupRole = result.data.role === "owner" ? "owner" : "moderator";
    const group = groupById.get(groupId);
    updateTeacher(teacher.email, (current) => ({
      ...current,
      groups: current.groups.some((entry) => entry.id === groupId)
        ? current.groups.map((entry) => (entry.id === groupId ? { ...entry, role } : entry))
        : [...current.groups, { id: groupId, name: group?.name ?? groupId, role }],
    }));
    toast(fmt(labels.assignedDone, { name: teacherName(teacher), group: group?.name ?? groupId }));
  }

  return (
    <section class="admin-teachers">
      <h2 class="admin-teachers-title">{labels.title}</h2>
      <p class="admin-hint">{labels.intro}</p>
      {error ? (
        <p class="admin-error" role="alert">
          {error}
        </p>
      ) : null}
      {teachers.length === 0 ? (
        <p class="empty-card">{labels.empty}</p>
      ) : (
        <div class="admin-teachers-list">
          {teachers.map((teacher) => {
            const name = teacherName(teacher);
            return (
              <article key={teacher.email} class="panel admin-teacher">
                <header class="admin-teacher-head">
                  <span class="admin-teacher-name">{name}</span>
                  <span class="admin-row-meta">{teacher.email}</span>
                </header>
                <div class="admin-teacher-powers">
                  <h3 class="admin-label">{labels.powers}</h3>
                  {teacher.groups.length === 0 ? (
                    <p class="admin-hint">{labels.noGroups}</p>
                  ) : (
                    <ul class="admin-teacher-groups">
                      {teacher.groups.map((group) => (
                        <li key={group.id} class="admin-teacher-group">
                          <span class="admin-teacher-group-name">{group.name}</span>
                          <span class={group.role === "owner" ? "admin-badge is-role" : "admin-badge"}>
                            {group.role === "owner" ? labels.roleOwner : labels.roleModerator}
                          </span>
                          {group.role === "moderator" ? (
                            <button
                              type="button"
                              class="btn-ghost btn-sm"
                              disabled={busy !== null}
                              onClick={() => void unassign(teacher, group)}
                            >
                              {labels.unassign}
                            </button>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                {groups.length === 0 ? (
                  <p class="admin-hint">{labels.noGroupsAvailable}</p>
                ) : (
                  <form class="admin-assign" onSubmit={(event) => void assign(event, teacher)}>
                    <label class="admin-label admin-assign-label">
                      {labels.assignLabel}
                      <select
                        class="input input-sm admin-assign-select"
                        name="groupId"
                        required
                        defaultValue={groups[0]?.id ?? ""}
                      >
                        {groups.map((group) => (
                          <option key={group.id} value={group.id}>
                            {groupOption(group, labels)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button class="btn-ghost btn-sm" type="submit" disabled={busy !== null}>
                      {labels.assign}
                    </button>
                  </form>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
