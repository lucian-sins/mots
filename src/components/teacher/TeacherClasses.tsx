import { useCallback, useEffect, useState } from "preact/hooks";
import { fmt, plural, translateMessage, type Dict, type Locale } from "../../i18n";
import { avatarFor } from "../../lib/avatar";
import type { AccessEntry } from "../../lib/class-access";
import type { AddStudentsResult, ClassSummary, UserHit } from "../../lib/classes";
import { refresh } from "../../lib/go";
import type { LearntLang } from "../../lib/lang";
import AvatarSvg from "../AvatarSvg";
import { Flag } from "../Flag";
import { LearntTiles } from "../LearntTiles";
import { CLASS_LEVELS, MAX_WEEKLY_GOAL } from "../teacher-panel-ui";
import { extraNickname } from "../teacher-ui";
import { ConfirmSheet } from "../ui/ConfirmSheet";
import { Icon } from "../ui/icons";
import { Sheet } from "../ui/Sheet";
import { toast } from "../ui/toast";
import AssignDeckSheet, { type AssignDeckOption } from "./AssignDeckSheet";
import ClassAccessList from "./ClassAccessList";
import JoinLinkCard from "./JoinLinkCard";
import ReuseClass from "./ReuseClass";
import { postTeacher } from "./post";
import { IconPicker } from "../IconPicker";
import { DeckGlyph } from "../DeckGlyph";
import { DEFAULT_CLASS_ICON, iconSetValue } from "../../lib/icon-set";

export interface ClassStudent {
  userId: string;
  role: "owner" | "moderator" | "member";
  displayName: string;
  fullName: string;
  avatar: string;
  level: string;
  teacher: boolean;
}

export interface TeacherClass extends ClassSummary {
  students: ClassStudent[];
}

interface Props {
  classes: TeacherClass[];
  decks: AssignDeckOption[];
  /** The language on screen: a new class starts with it. */
  lang: LearntLang;
  /** Opens this sheet on arrival (the shortcuts of the overview). */
  start?: "new" | "assign";
  labels: Dict["teach"]["classes"];
  sharing: Dict["sharing"];
  tools: Dict["teach"]["tools"];
  iconLabels: Dict["deckUi"]["iconSet"];
  ui: Dict["ui"];
  locale: Locale;
  timeZone: string;
  networkError: string;
}

interface ClassFormState {
  lang: LearntLang;
  name: string;
  emoji: string;
  level: string;
  schedule: string;
  term: string;
  description: string;
  weeklyGoal: string;
}

type SheetState = { mode: "create" } | { mode: "edit"; id: string };

type ConfirmAction =
  | { type: "archive"; classId: string; name: string }
  | { type: "remove"; classId: string; email: string; name: string };

interface AddSummary {
  added: string[];
  already: string[];
  unknown: string[];
  blocked: string[];
}

const emptyForm = (lang: LearntLang): ClassFormState => ({
  lang,
  name: "",
  emoji: iconSetValue(DEFAULT_CLASS_ICON),
  level: "",
  schedule: "",
  term: "",
  description: "",
  weeklyGoal: "0",
});

const formFromClass = (cls: TeacherClass): ClassFormState => ({
  lang: cls.lang,
  name: cls.name,
  emoji: cls.emoji,
  level: cls.level,
  schedule: cls.schedule,
  term: cls.term,
  description: cls.description,
  weeklyGoal: String(cls.weeklyGoal),
});

const hitToStudent = (hit: UserHit): ClassStudent => ({
  userId: hit.email,
  role: "member",
  displayName: hit.displayName,
  fullName: hit.fullName,
  avatar: hit.avatar,
  level: hit.level,
  teacher: false,
});

function PersonName({ fullName, nickname }: { fullName: string; nickname: string }) {
  const nick = extraNickname(fullName, nickname);
  return (
    <span class="person-name">
      <span class="truncate">{fullName.trim() || nickname}</span>
      {nick ? <span class="person-nick">{nick}</span> : null}
    </span>
  );
}

/** Teacher panel, Classes tab: class cards, create/edit sheet, manage students. */
export default function TeacherClasses({ classes: initial, decks, lang, start, labels, sharing, tools, iconLabels, ui, locale, timeZone, networkError }: Props) {
  const [classes, setClasses] = useState<TeacherClass[]>(initial);
  const [showArchived, setShowArchived] = useState(false);
  const [sheet, setSheet] = useState<SheetState | null>(null);
  const [form, setForm] = useState<ClassFormState>(emptyForm(lang));
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmAction | null>(null);
  const [assignOpen, setAssignOpen] = useState(false);

  const [openClassId, setOpenClassId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<UserHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState("");
  const [summary, setSummary] = useState<AddSummary | null>(null);
  const [accessVersion, setAccessVersion] = useState(0);
  const [moveError, setMoveError] = useState("");
  const [movingKey, setMovingKey] = useState<string | null>(null);

  const active = classes.filter((cls) => !cls.archived);
  const archived = classes.filter((cls) => cls.archived);
  const visible = showArchived ? archived : active;
  const flags = new Set(classes.map((cls) => cls.lang)).size > 1;
  const openLang = classes.find((cls) => cls.id === openClassId)?.lang;
  const editing = sheet?.mode === "edit" ? classes.find((cls) => cls.id === sheet.id) ?? null : null;
  const sheetOpen = sheet?.mode === "create" || editing !== null;

  useEffect(() => {
    const q = query.trim();
    if (!openClassId || q.length < 2) {
      setHits([]);
      setSearchError("");
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      const result = await postTeacher<{ users: UserHit[] }>(
        "/api/teach/students",
        { op: "search", query: q, lang: openLang },
        networkError,
      );
      if (cancelled) return;
      setSearching(false);
      if (result.ok) {
        setHits(Array.isArray(result.data.users) ? result.data.users : []);
        setSearchError("");
      } else {
        setHits([]);
        setSearchError(result.error);
      }
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, openClassId, openLang, networkError]);

  useEffect(() => {
    if (!start) return;
    const begin = () => {
      // Once: a reload, or coming back, shows the plain list.
      history.replaceState(history.state, "", "/app/teach?tab=classes");
      if (start === "new") openCreate();
      else setAssignOpen(true);
    };
    // Coming from another page of the app, this can run before the address has changed: a sheet adds
    // its own history step, so it has to wait for the page's.
    if (new URLSearchParams(location.search).get("do") === start) return begin();
    document.addEventListener("astro:page-load", begin, { once: true });
    return () => document.removeEventListener("astro:page-load", begin);
  }, []);

  function openCreate() {
    setForm(emptyForm(lang));
    setFormError("");
    setSheet({ mode: "create" });
  }

  function openEdit(cls: TeacherClass) {
    setForm(formFromClass(cls));
    setFormError("");
    setSheet({ mode: "edit", id: cls.id });
  }

  const syncRoster = useCallback((classId: string, entries: AccessEntry[]) => {
    setClasses((current) =>
      current.map((cls) => {
        if (cls.id !== classId) return cls;
        const teachers = cls.students.filter((student) => student.role !== "member");
        const previous = new Map(
          cls.students.filter((student) => student.role === "member").map((student) => [student.userId, student]),
        );
        const members = entries
          .filter((entry) => entry.status !== "pending")
          .map((entry): ClassStudent => {
            const old = previous.get(entry.email);
            if (old) return { ...old, displayName: old.displayName || entry.displayName };
            return {
              userId: entry.email,
              role: "member",
              displayName: entry.displayName || entry.email,
              fullName: "",
              avatar: "",
              level: "",
              teacher: false,
            };
          });
        return { ...cls, students: [...teachers, ...members], studentCount: members.length };
      }),
    );
  }, []);

  function resetManage() {
    setQuery("");
    setHits([]);
    setSearching(false);
    setSearchError("");
    setSelected({});
    setAddError("");
    setSummary(null);
    setMoveError("");
    setMovingKey(null);
  }

  function toggleManage(id: string) {
    resetManage();
    setOpenClassId((current) => (current === id ? null : id));
  }

  async function saveClass() {
    if (busy) return;
    setBusy(true);
    setFormError("");
    const weeklyGoal = Number(form.weeklyGoal);
    const body = {
      op: sheet?.mode === "edit" ? "update" : "create",
      ...(sheet?.mode === "edit" ? { id: sheet.id } : {}),
      lang: form.lang,
      name: form.name.trim(),
      emoji: form.emoji.trim(),
      level: form.level,
      schedule: form.schedule.trim(),
      term: form.term.trim(),
      description: form.description.trim(),
      weeklyGoal,
    };
    const result = await postTeacher<{ id?: string }>("/api/teach/classes", body, networkError);
    setBusy(false);
    if (!result.ok) {
      setFormError(translateMessage(result.error, locale));
      return;
    }
    if (sheet?.mode === "edit") {
      setClasses((current) =>
        current.map((cls) =>
          cls.id === sheet.id
            ? {
                ...cls,
                lang: body.lang,
                name: body.name,
                emoji: body.emoji,
                level: body.level,
                schedule: body.schedule,
                term: body.term,
                description: body.description,
                weeklyGoal,
              }
            : cls,
        ),
      );
      toast(labels.saved);
    } else {
      const id = typeof result.data.id === "string" ? result.data.id : crypto.randomUUID();
      const created: TeacherClass = {
        id,
        name: body.name,
        lang: body.lang,
        empty: true,
        emoji: body.emoji,
        color: "",
        level: body.level,
        schedule: body.schedule,
        term: body.term,
        description: body.description,
        weeklyGoal,
        archived: false,
        studentCount: 0,
        myRole: "owner",
        students: [],
      };
      setClasses((current) => [created, ...current]);
      toast(labels.created);
    }
    setSheet(null);
    // A class of the other language puts that one on screen: the decks for it are the ones they need now.
    if (sheet?.mode === "create" && body.lang !== lang) refresh();
  }

  async function archiveClass(classId: string) {
    if (busy) return;
    setBusy(true);
    const result = await postTeacher<Record<string, unknown>>("/api/teach/classes", { op: "archive", id: classId }, networkError);
    setBusy(false);
    if (!result.ok) return toast(result.error);
    setClasses((current) => current.map((cls) => (cls.id === classId ? { ...cls, archived: true } : cls)));
    if (openClassId === classId) {
      resetManage();
      setOpenClassId(null);
    }
    toast(labels.archiveDone);
  }

  async function restoreClass(classId: string) {
    if (busy) return;
    setBusy(true);
    const result = await postTeacher<Record<string, unknown>>("/api/teach/classes", { op: "unarchive", id: classId }, networkError);
    setBusy(false);
    if (!result.ok) return toast(result.error);
    setClasses((current) => current.map((cls) => (cls.id === classId ? { ...cls, archived: false } : cls)));
    toast(labels.restoreDone);
  }

  async function removeStudent(classId: string, email: string, name: string) {
    if (busy) return;
    setBusy(true);
    const result = await postTeacher<Record<string, unknown>>("/api/teach/students", { op: "remove", id: classId, email }, networkError);
    setBusy(false);
    if (!result.ok) return toast(result.error);
    setClasses((current) =>
      current.map((cls) => {
        if (cls.id !== classId) return cls;
        const students = cls.students.filter((student) => student.userId !== email);
        return { ...cls, students, studentCount: Math.max(0, cls.studentCount - (cls.students.length - students.length)) };
      }),
    );
    setAccessVersion((value) => value + 1);
    toast(fmt(labels.removedDone, { name }));
  }

  async function moveStudent(classId: string, email: string, toId: string, name: string) {
    if (movingKey) return;
    if (!toId) return;
    const target = classes.find((cls) => cls.id === toId);
    if (!target) return;
    setMoveError("");
    setMovingKey(`${classId}:${email}`);
    const result = await postTeacher<Record<string, unknown>>(
      "/api/teach/classes",
      { op: "move-student", email, fromId: classId, toId },
      networkError,
    );
    setMovingKey(null);
    if (!result.ok) {
      setMoveError(translateMessage(result.error, locale));
      return;
    }
    setClasses((current) => {
      const student = current.find((cls) => cls.id === classId)?.students.find((item) => item.userId === email);
      return current.map((cls) => {
        if (cls.id === classId) {
          const students = cls.students.filter((item) => item.userId !== email);
          return { ...cls, students, studentCount: Math.max(0, cls.studentCount - 1) };
        }
        if (cls.id === toId && student && !cls.students.some((item) => item.userId === email)) {
          return { ...cls, students: [...cls.students, student], studentCount: cls.studentCount + 1 };
        }
        return cls;
      });
    });
    setAccessVersion((value) => value + 1);
    toast(fmt(labels.moveDone, { name, class: target.name }));
  }

  async function addSelected(classId: string) {
    if (addBusy) return;
    const emails = hits.filter((hit) => selected[hit.email]).map((hit) => hit.email);
    if (emails.length === 0) return;
    setAddBusy(true);
    setAddError("");
    const result = await postTeacher<AddStudentsResult>("/api/teach/students", { op: "add", id: classId, emails }, networkError);
    setAddBusy(false);
    if (!result.ok) {
      setAddError(result.error);
      return;
    }
    const next: AddSummary = {
      added: Array.isArray(result.data.added) ? result.data.added : [],
      already: Array.isArray(result.data.already) ? result.data.already : [],
      unknown: Array.isArray(result.data.unknown) ? result.data.unknown : [],
      blocked: Array.isArray(result.data.blocked) ? result.data.blocked : [],
    };
    setSummary(next);
    setSelected({});
    const addedSet = new Set(next.added);
    setClasses((current) =>
      current.map((cls) => {
        if (cls.id !== classId) return cls;
        const incoming = hits
          .filter((hit) => addedSet.has(hit.email) && !cls.students.some((student) => student.userId === hit.email))
          .map(hitToStudent);
        return {
          ...cls,
          students: [...cls.students, ...incoming],
          studentCount: cls.studentCount + incoming.length,
        };
      }),
    );
    if (next.added.length > 0) setAccessVersion((value) => value + 1);
    if (next.added.length > 0) toast(labels.addDone);
  }

  const summaryRows = summary
    ? ([
        ["resultAdded", summary.added],
        ["resultAlready", summary.already],
        ["resultUnknown", summary.unknown],
        ["resultBlocked", summary.blocked],
      ] as const)
    : [];
  const selectedCount = hits.filter((hit) => selected[hit.email]).length;

  return (
    <div class="teacher-classes">
      <div class="teacher-classes-toolbar">
        <button type="button" class="btn-primary btn-sm" onClick={openCreate}>
          <Icon name="plus" size={18} />
          {labels.new}
        </button>
        <button type="button" class="btn-ghost btn-sm" onClick={() => setAssignOpen(true)}>
          {labels.assignDeck}
        </button>
        {(archived.length > 0 || showArchived) && (
          <button
            type="button"
            class="btn-quiet"
            aria-pressed={showArchived ? "true" : "false"}
            onClick={() => setShowArchived((value) => !value)}
          >
            {fmt(showArchived ? labels.showActive : labels.showArchived, { n: showArchived ? active.length : archived.length })}
          </button>
        )}
      </div>

      {visible.length === 0 ? (
        <div class="empty-card">
          <p class="font-display text-xl">{showArchived ? labels.emptyArchived : labels.empty}</p>
        </div>
      ) : (
        <div class="teacher-class-list">
          {visible.map((cls) => {
            const open = openClassId === cls.id;
            const roster = cls.students.filter((student) => student.role !== "owner");
            const otherActive = active.filter((candidate) => candidate.id !== cls.id);
            return (
              <article class="panel teacher-class-card" key={cls.id}>
                <div class="teacher-class-head">
                  <span class="teacher-class-emoji" aria-hidden="true">
                    <DeckGlyph value={cls.emoji || iconSetValue(DEFAULT_CLASS_ICON)} size={38} />
                  </span>
                  <div class="teacher-class-text">
                    <h2 class="teacher-class-name">
                      <a href={`/app/groups/${cls.id}`}>{cls.name}</a>
                    </h2>
                    <p class="facts">
                      {flags && <span><Flag lang={cls.lang} name={ui.flags[cls.lang]} /></span>}
                      {[cls.level, cls.schedule, cls.term, cls.archived ? labels.archivedBadge : ""].filter(Boolean).map((fact) => (
                        <span key={fact}>{fact}</span>
                      ))}
                    </p>
                    <p class="facts">
                      <span>{plural(labels.studentCount, cls.studentCount)}</span>
                      <span>{cls.weeklyGoal > 0 ? fmt(labels.weeklyGoal, { n: cls.weeklyGoal }) : labels.noGoal}</span>
                    </p>
                    {cls.description && <p class="teacher-class-desc">{cls.description}</p>}
                  </div>
                </div>

                <div class="teacher-class-actions">
                  <a class="btn-ghost btn-sm" href={`/app/groups/${cls.id}`}>
                    {labels.open}
                  </a>
                  {cls.archived ? (
                    <button type="button" class="btn-ghost btn-sm" disabled={busy} onClick={() => void restoreClass(cls.id)}>
                      {labels.restore}
                    </button>
                  ) : (
                    <button type="button" class="btn-ghost btn-sm" aria-expanded={open ? "true" : "false"} onClick={() => toggleManage(cls.id)}>
                      {open ? labels.hideManage : labels.manage}
                    </button>
                  )}
                  <button type="button" class="btn-quiet" onClick={() => openEdit(cls)}>
                    {labels.editShort}
                  </button>
                  <a class="btn-quiet" href={`/api/teach/grades?class=${cls.id}`} download>
                    {tools.grades}
                  </a>
                  <ReuseClass id={cls.id} name={cls.name} labels={tools} ui={ui} locale={locale} networkError={networkError} />
                </div>

                {open && !cls.archived && (
                  <div class="teacher-manage">
                    <JoinLinkCard
                      classId={cls.id}
                      className={cls.name}
                      labels={labels}
                      ui={ui}
                      locale={locale}
                      timeZone={timeZone}
                      networkError={networkError}
                    />

                    <ClassAccessList
                      classId={cls.id}
                      labels={labels}
                      ui={ui}
                      locale={locale}
                      timeZone={timeZone}
                      networkError={networkError}
                      version={accessVersion}
                      onEntriesChange={(entries) => syncRoster(cls.id, entries)}
                    />

                    <section class="teacher-roster-section">
                      <h3 class="teacher-subhead">{labels.roster}</h3>
                      {moveError && (
                        <p class="admin-error" role="alert">
                          {moveError}
                        </p>
                      )}
                      {roster.length === 0 ? (
                        <p class="admin-hint">{labels.rosterEmpty}</p>
                      ) : (
                        <ul class="teacher-student-list">
                          {roster.map((student) => {
                            const movingThis = movingKey === `${cls.id}:${student.userId}`;
                            const personName = student.fullName.trim() || student.displayName;
                            return (
                              <li class="teacher-student-row" key={student.userId}>
                                <AvatarSvg config={avatarFor(student.avatar, student.userId)} size={32} decorative />
                                <span class="min-w-0 flex-1">
                                  <span class="text-sm font-medium">
                                    <PersonName fullName={student.fullName} nickname={student.displayName} />
                                  </span>
                                  {student.level && <span class="block text-xs text-ink-soft">{student.level}</span>}
                                </span>
                                <div class="teacher-student-actions">
                                  <select
                                    class="input move-select"
                                    aria-label={fmt(labels.moveSelectLabel, { name: personName })}
                                    value=""
                                    disabled={otherActive.length === 0 || movingKey !== null || busy}
                                    onChange={(event) => {
                                      const select = event.target as HTMLSelectElement;
                                      const toId = select.value;
                                      select.value = "";
                                      if (toId) void moveStudent(cls.id, student.userId, toId, personName);
                                    }}
                                  >
                                    <option value="">
                                      {movingThis
                                        ? labels.moveBusy
                                        : otherActive.length === 0
                                          ? labels.moveUnavailable
                                          : labels.moveToClass}
                                    </option>
                                    {otherActive.map((target) => (
                                      <option key={target.id} value={target.id}>
                                        {target.name}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    class="btn-quiet btn-delete"
                                    disabled={busy || movingKey !== null}
                                    onClick={() =>
                                      setConfirm({
                                        type: "remove",
                                        classId: cls.id,
                                        email: student.userId,
                                        name: personName,
                                      })
                                    }
                                  >
                                    {labels.remove}
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </section>

                    <section class="teacher-add">
                      <h3 class="teacher-subhead">{labels.addTitle}</h3>
                      <label class="block text-sm font-medium" for={`student-search-${cls.id}`}>
                        {labels.searchLabel}
                        <input
                          id={`student-search-${cls.id}`}
                          type="search"
                          class="input mt-1.5"
                          value={query}
                          placeholder={labels.searchPlaceholder}
                          onInput={(event) => {
                            setQuery((event.target as HTMLInputElement).value);
                            setSelected({});
                            setSummary(null);
                          }}
                        />
                      </label>
                      <p class="admin-hint mt-1">{labels.searchHint}</p>
                      {searchError && (
                        <p class="admin-error mt-2" role="alert">
                          {searchError}
                        </p>
                      )}
                      {query.trim().length >= 2 && !searchError && (
                        <>
                          {searching && <p class="admin-hint mt-2">{labels.searching}</p>}
                          {!searching && hits.length === 0 && <p class="admin-hint mt-2">{labels.searchEmpty}</p>}
                          {hits.length > 0 && (
                            <ul class="teacher-hits">
                              {hits.map((hit) => {
                                const label = hit.fullName.trim() || hit.displayName;
                                return (
                                  <li key={hit.email}>
                                    <label class="teacher-hit">
                                      <input
                                        type="checkbox"
                                        checked={!!selected[hit.email]}
                                        aria-label={fmt(labels.selectPerson, { name: label })}
                                        onChange={(event) =>
                                          setSelected((current) => ({
                                            ...current,
                                            [hit.email]: (event.target as HTMLInputElement).checked,
                                          }))
                                        }
                                      />
                                      <AvatarSvg config={avatarFor(hit.avatar, hit.email)} size={32} decorative />
                                      <span class="min-w-0 flex-1">
                                        <span class="text-sm font-medium">
                                          <PersonName fullName={hit.fullName} nickname={hit.displayName} />
                                        </span>
                                        <span class="block text-xs text-ink-soft">
                                          {hit.email}
                                          {hit.level ? ` · ${labels.selfLevel}: ${hit.level}` : ""}
                                        </span>
                                      </span>
                                    </label>
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {addError && (
                            <p class="admin-error mt-2" role="alert">
                              {addError}
                            </p>
                          )}
                          <button
                            type="button"
                            class="btn-primary btn-sm mt-3"
                            disabled={selectedCount === 0 || addBusy}
                            onClick={() => void addSelected(cls.id)}
                          >
                            {selectedCount > 0 ? plural(labels.addSelected, selectedCount) : labels.add}
                          </button>
                        </>
                      )}
                      {summary && (
                        <div class="teacher-add-summary" role="status">
                          <p class="text-sm font-semibold">{labels.resultTitle}</p>
                          <ul>
                            {summaryRows.map(([key, list]) => (
                              <li key={key} class={list.length > 0 ? "is-on" : "is-off"}>
                                {fmt(labels[key], { n: list.length, list: list.length > 0 ? list.join(", ") : "—" })}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <Sheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.mode === "edit" ? labels.edit : labels.new}
        closeLabel={ui.close}
      >
        {sheetOpen && (
          <form
            class="teacher-class-form"
            onSubmit={(event) => {
              event.preventDefault();
              void saveClass();
            }}
          >
            {formError && (
              <p class="admin-error" role="alert">
                {formError}
              </p>
            )}
            {(!editing || editing.empty) && (
              <div>
                <span class="admin-label" id="class-lang">{labels.lang}</span>
                <div class="mt-1.5">
                  <LearntTiles name="lang" value={form.lang} names={ui.flags} labelledBy="class-lang" onChange={(next) => setForm({ ...form, lang: next })} />
                </div>
              </div>
            )}
            <label class="admin-label">
              {labels.name}
              <input
                class="input mt-1.5"
                name="name"
                value={form.name}
                required
                maxlength={60}
                onInput={(event) => setForm({ ...form, name: (event.target as HTMLInputElement).value })}
              />
            </label>
            <div class="grid gap-3">
              <label class="admin-label">
                {labels.level}
                <select
                  class="input mt-1.5"
                  name="level"
                  value={form.level}
                  onChange={(event) => setForm({ ...form, level: (event.target as HTMLSelectElement).value })}
                >
                  <option value="">{labels.levelNone}</option>
                  {CLASS_LEVELS.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div class="admin-label">
              {labels.emoji}
              <div class="mt-1.5">
                <IconPicker value={form.emoji} onChange={(emoji) => setForm({ ...form, emoji })} labels={iconLabels} />
              </div>
            </div>
            <div class="grid gap-3 sm:grid-cols-2">
              <label class="admin-label">
                {labels.schedule}
                <input
                  class="input mt-1.5"
                  name="schedule"
                  value={form.schedule}
                  maxlength={60}
                  onInput={(event) => setForm({ ...form, schedule: (event.target as HTMLInputElement).value })}
                />
              </label>
              <label class="admin-label">
                {labels.term}
                <input
                  class="input mt-1.5"
                  name="term"
                  value={form.term}
                  maxlength={40}
                  onInput={(event) => setForm({ ...form, term: (event.target as HTMLInputElement).value })}
                />
              </label>
            </div>
            <label class="admin-label">
              {labels.description}
              <textarea
                class="input admin-textarea mt-1.5"
                name="description"
                value={form.description}
                maxlength={300}
                onInput={(event) => setForm({ ...form, description: (event.target as HTMLTextAreaElement).value })}
              />
            </label>
            <label class="admin-label">
              {labels.weeklyGoalLabel}
              <input
                class="input mt-1.5"
                type="number"
                name="weeklyGoal"
                min="0"
                max={MAX_WEEKLY_GOAL}
                step="1"
                required
                value={form.weeklyGoal}
                onInput={(event) => setForm({ ...form, weeklyGoal: (event.target as HTMLInputElement).value })}
              />
              <span class="admin-hint mt-1 block font-normal">{labels.weeklyGoalHint}</span>
            </label>
            <div class="teacher-form-actions">
              <button class="btn-primary" type="submit" disabled={busy}>
                {sheet?.mode === "edit" ? labels.save : labels.create}
              </button>
              {editing && !editing.archived && (
                <button
                  type="button"
                  class="btn-ghost btn-delete"
                  disabled={busy}
                  onClick={() => {
                    const target = editing;
                    setSheet(null);
                    setConfirm({ type: "archive", classId: target.id, name: target.name });
                  }}
                >
                  {labels.archive}
                </button>
              )}
            </div>
          </form>
        )}
      </Sheet>

      <AssignDeckSheet
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        classes={active.map(({ id, name, emoji, lang }) => ({ id, name, emoji, lang }))}
        decks={decks}
        labels={labels}
        sharing={sharing}
        ui={ui}
        locale={locale}
        networkError={networkError}
      />

      <ConfirmSheet
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        onConfirm={() => {
          const action = confirm;
          if (!action) return;
          if (action.type === "archive") void archiveClass(action.classId);
          else void removeStudent(action.classId, action.email, action.name);
        }}
        title={
          confirm
            ? fmt(confirm.type === "archive" ? labels.archiveTitle : labels.removeTitle, { name: confirm.name })
            : ""
        }
        consequence={<p>{confirm?.type === "archive" ? labels.archiveBody : labels.removeBody}</p>}
        confirmLabel={confirm?.type === "archive" ? labels.archiveConfirm : labels.removeConfirm}
        labels={ui}
      />
    </div>
  );
}
