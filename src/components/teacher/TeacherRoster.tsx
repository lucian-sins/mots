import { useState } from "preact/hooks";
import { fmt, formatDate, plural, type Dict, type Locale } from "../../i18n";
import { avatarFor } from "../../lib/avatar";
import type { RosterRow, StudentMarkers } from "../../lib/classes";
import AvatarSvg from "../AvatarSvg";
import {
  addTags,
  CLASS_LEVELS,
  MAX_TAG_LENGTH,
  MAX_TAGS,
  removeTag,
} from "../teacher-panel-ui";
import { accuracyPercent, extraNickname } from "../teacher-ui";
import { Icon } from "../ui/icons";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";
import { postTeacher } from "./post";

interface Props {
  rows: RosterRow[];
  /** The page of each student, by email. */
  pages: Record<string, string>;
  allTags: string[];
  labels: Dict["teach"]["students"];
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
}

/** Teacher panel, Students tab: roster table and the private markers editor sheet. */
export default function TeacherRoster({
  rows: initial,
  pages,
  allTags,
  labels,
  ui,
  locale,
  timeZone,
  networkError,
}: Props) {
  const [rows, setRows] = useState<RosterRow[]>(initial);
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [level, setLevel] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [tagError, setTagError] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const editing = rows.find((row) => row.email === editingEmail) ?? null;
  const nameOf = (row: RosterRow) => row.fullName.trim() || row.displayName;
  /** The teacher's own mark for the level; without one, what the student says of themselves. */
  const levelOf = (row: RosterRow) => row.markers.level || row.selfLevel;
  const anyTags = rows.some((row) => row.markers.tags.length > 0);

  function openEditor(row: RosterRow) {
    setEditingEmail(row.email);
    setLevel(row.markers.level);
    setTags([...row.markers.tags]);
    setTagInput("");
    setTagError("");
    setNote(row.markers.note);
    setError("");
  }

  function tagErrorText(code: string): string {
    if (code === "max") return fmt(labels.tagMax, { n: MAX_TAGS });
    if (code === "length") return fmt(labels.tagTooLong, { n: MAX_TAG_LENGTH });
    return "";
  }

  function commitTag(raw: string): string[] {
    const result = addTags(tags, raw);
    setTags(result.tags);
    setTagError(tagErrorText(result.error));
    return result.tags;
  }

  function onTagInput(value: string) {
    if (!value.includes(",")) {
      setTagInput(value);
      return;
    }
    const parts = value.split(",");
    const rest = parts.pop() ?? "";
    commitTag(parts.join(","));
    setTagInput(rest);
  }

  async function save() {
    if (saving || !editing) return;
    setSaving(true);
    setError("");
    let finalTags = tags;
    if (tagInput.trim()) {
      const result = addTags(tags, tagInput);
      if (result.error) {
        setTags(result.tags);
        setTagInput("");
        setTagError(tagErrorText(result.error));
        setSaving(false);
        return;
      }
      finalTags = result.tags;
      setTags(finalTags);
      setTagInput("");
    }
    const result = await postTeacher<{ markers: StudentMarkers }>(
      "/api/teach/students",
      { op: "markers", student: editing.email, level, tags: finalTags, note },
      networkError,
    );
    setSaving(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const markers = result.data.markers ?? { level, tags: finalTags, note: note.trim() };
    const email = editing.email;
    setRows((current) => current.map((row) => (row.email === email ? { ...row, markers } : row)));
    toast(labels.saved);
    setEditingEmail(null);
  }

  const suggestions = allTags.filter((tag) => !tags.some((item) => item.toLowerCase() === tag.toLowerCase()));

  if (rows.length === 0) {
    return (
      <div class="empty-card">
        <p class="font-display text-xl">{labels.empty}</p>
      </div>
    );
  }

  return (
    <div class="panel teacher-roster-panel">
      <div class="class-progress-scroll">
        <table class="class-progress-table teacher-roster-table">
          <thead>
            <tr>
              <th scope="col">{labels.student}</th>
              <th scope="col">{labels.classes}</th>
              <th scope="col">{labels.level}</th>
              {anyTags && <th scope="col">{labels.tags}</th>}
              <th scope="col">{labels.lastActive}</th>
              <th scope="col" class="is-number">{labels.reviews7}</th>
              <th scope="col" class="is-number">{labels.accuracy7}</th>
              <th scope="col"><span class="sr-only">{labels.edit}</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const full = row.fullName.trim();
              const nickname = row.displayName;
              const nick = extraNickname(full, nickname);
              return (
                <tr key={row.email}>
                  <th scope="row">
                    <span class="class-member">
                      <AvatarSvg config={avatarFor(row.avatar, row.email)} size={32} decorative />
                      <span class="class-member-name teacher-roster-person">
                        <span class="roster-who">
                          <span class="person-name">
                            <a href={pages[row.email]}>{full || nickname}</a>
                            {nick ? <span class="person-nick">{nick}</span> : null}
                          </span>
                          {row.belowGoal ? <span class="admin-badge is-bad">{labels.belowGoal}</span> : null}
                        </span>
                        {/* Phones: the row in one line of words, instead of a table. */}
                        <span class="facts roster-line">
                          {row.classes.map((cls) => (
                            <span key={cls.name}>{cls.name}</span>
                          ))}
                          {levelOf(row) && <span>{levelOf(row)}</span>}
                          <span>{plural(labels.weekLine, row.reviews7)}</span>
                          {row.accuracy7 !== null && <span>{fmt(labels.accuracyLine, { p: accuracyPercent(row.accuracy7) })}</span>}
                          {row.reviews7 === 0 && <span>{`${labels.lastActive}: ${row.lastActive ? formatDate(row.lastActive, locale, timeZone) : labels.never.toLowerCase()}`}</span>}
                          {row.markers.tags.map((tag) => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td>
                    {row.classes.length > 0
                      ? row.classes.map((cls) => (
                          <span class="block" key={cls.name}>
                            {cls.name}
                          </span>
                        ))
                      : "—"}
                  </td>
                  <td title={row.markers.level ? labels.teacherLevel : labels.selfLevel}>{levelOf(row) || "—"}</td>
                  {anyTags && (
                    <td>
                      {row.markers.tags.length > 0 ? (
                        <span class="tag-chips">
                          {row.markers.tags.map((tag) => (
                            <span class="chip" key={tag}>
                              {tag}
                            </span>
                          ))}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                  )}
                  <td class="tabular-nums">
                    {row.lastActive ? formatDate(row.lastActive, locale, timeZone) : labels.never}
                  </td>
                  <td class="tabular-nums is-number">{row.reviews7}</td>
                  <td class="tabular-nums is-number">{accuracyPercent(row.accuracy7)}</td>
                  <td class="roster-edit-cell">
                    <button type="button" class="btn-quiet" onClick={() => openEditor(row)}>
                      {labels.edit}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Sheet
        open={!!editing}
        onClose={() => setEditingEmail(null)}
        title={editing ? fmt(labels.markersTitle, { name: nameOf(editing) }) : ""}
        closeLabel={ui.close}
      >
        {editing && (
          <form
            class="teacher-markers-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <p class="teacher-private-hint">{labels.privateHint}</p>
            {error && (
              <p class="admin-error" role="alert">
                {error}
              </p>
            )}
            <label class="admin-label">
              {labels.markerLevel}
              <select
                class="input mt-1.5"
                name="markerLevel"
                value={level}
                onChange={(event) => setLevel((event.target as HTMLSelectElement).value)}
              >
                <option value="">{labels.levelNone}</option>
                {CLASS_LEVELS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <div class="admin-field">
              <span class="admin-label">{labels.tagsLabel}</span>
              {tags.length > 0 && (
                <div class="tag-chips">
                  {tags.map((tag) => (
                    <span class="chip tag-chip" key={tag}>
                      {tag}
                      <button
                        type="button"
                        class="tag-chip-remove"
                        aria-label={fmt(labels.tagRemove, { tag })}
                        onClick={() => setTags(removeTag(tags, tag))}
                      >
                        <Icon name="close" size={14} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div class="tag-input-row">
                <input
                  class="input"
                  name="tag"
                  value={tagInput}
                  maxlength={MAX_TAG_LENGTH}
                  placeholder={labels.tagPlaceholder}
                  aria-label={labels.tagsLabel}
                  onInput={(event) => onTagInput((event.target as HTMLInputElement).value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === ",") {
                      event.preventDefault();
                      if (tagInput.trim()) {
                        commitTag(tagInput);
                        setTagInput("");
                      }
                    }
                  }}
                />
                <button
                  type="button"
                  class="btn-ghost btn-sm"
                  onClick={() => {
                    if (tagInput.trim()) {
                      commitTag(tagInput);
                      setTagInput("");
                    }
                  }}
                >
                  {labels.tagAdd}
                </button>
              </div>
              {tagError && (
                <p class="admin-error" role="alert">
                  {tagError}
                </p>
              )}
              {suggestions.length > 0 && (
                <div class="tag-suggestions">
                  <span class="admin-hint">{labels.tagSuggestions}:</span>
                  {suggestions.map((tag) => (
                    <button
                      type="button"
                      class="chip chip-btn"
                      key={tag}
                      onClick={() => {
                        commitTag(tag);
                        setTagInput("");
                      }}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <label class="admin-label">
              {labels.note}
              <textarea
                class="input admin-textarea mt-1.5"
                name="note"
                maxlength={1000}
                value={note}
                placeholder={labels.notePlaceholder}
                onInput={(event) => setNote((event.target as HTMLTextAreaElement).value)}
              />
            </label>

            <div class="teacher-form-actions">
              <button class="btn-primary" type="submit" disabled={saving}>
                {labels.save}
              </button>
              <button type="button" class="btn-ghost" onClick={() => setEditingEmail(null)}>
                {ui.cancel}
              </button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}
