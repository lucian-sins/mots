/**
 * Database access — Turso (libSQL), a SQLite-compatible database.
 *
 * Local development needs no account: TURSO_DATABASE_URL defaults to
 * `file:local.db` (a plain SQLite file, git-ignored).
 * Production: set TURSO_DATABASE_URL (libsql://...) and TURSO_AUTH_TOKEN in
 * the Vercel project settings.
 *
 * Schema changes are applied with CREATE TABLE IF NOT EXISTS plus additive
 * ALTER TABLE ... ADD COLUMN migrations (duplicates ignored), so existing
 * databases upgrade in place on the next cold start.
 */

import { createClient, type Client } from "@libsql/client";

export const SCHEMA_STATEMENTS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS allowed_emails (
    email TEXT PRIMARY KEY,
    created_at TEXT NOT NULL,
    added_by TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id)`,
  `CREATE TABLE IF NOT EXISTS login_attempts (
    key TEXT PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cache (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  // Expired rows are deleted in batches (see pruneExpiredCache); this makes that a range scan.
  `CREATE INDEX IF NOT EXISTS idx_cache_expires ON cache (expires_at)`,
  `CREATE TABLE IF NOT EXISTS decks (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    mode TEXT NOT NULL,
    article_mode TEXT NOT NULL DEFAULT 'definite',
    new_per_day INTEGER NOT NULL DEFAULT 20,
    reviews_per_day INTEGER NOT NULL DEFAULT 200,
    typing_mode INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_decks_user ON decks (user_id)`,
  `CREATE TABLE IF NOT EXISTS cards (
    id TEXT PRIMARY KEY,
    deck_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    text TEXT NOT NULL,
    answer TEXT NOT NULL,
    source_gender TEXT NOT NULL DEFAULT '',
    target_gender TEXT NOT NULL DEFAULT '',
    ipa TEXT NOT NULL DEFAULT '',
    fsrs TEXT NOT NULL DEFAULT '',
    due TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_unique ON cards (deck_id, text, answer)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_deck ON cards (deck_id)`,
  `CREATE INDEX IF NOT EXISTS idx_cards_user ON cards (user_id)`,
  // Cards that still carry progress from before card_progress existed. The data migration below
  // reads only these rows, so a cold start no longer scans the whole table (the index is empty once migrated).
  `CREATE INDEX IF NOT EXISTS idx_cards_legacy_fsrs ON cards (id) WHERE fsrs != ''`,
  // Deck page, study queue: a deck's cards newest first, already in the order listCards asks for.
  `CREATE INDEX IF NOT EXISTS idx_cards_deck_created ON cards (deck_id, created_at DESC, text COLLATE NOCASE)`,
  // "Decks shared with me" lists newest-changed first.
  `CREATE INDEX IF NOT EXISTS idx_decks_updated ON decks (updated_at)`,
  // Admin user list, newest first.
  `CREATE INDEX IF NOT EXISTS idx_users_created ON users (created_at)`,
  `CREATE TABLE IF NOT EXISTS review_logs (
    id TEXT PRIMARY KEY,
    card_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    deck_id TEXT NOT NULL,
    rating INTEGER NOT NULL,
    state INTEGER NOT NULL DEFAULT 0,
    was_new INTEGER NOT NULL DEFAULT 0,
    reviewed_at TEXT NOT NULL,
    duration_ms INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_review_logs_user ON review_logs (user_id, reviewed_at)`,
  `CREATE INDEX IF NOT EXISTS idx_review_logs_deck ON review_logs (deck_id, reviewed_at)`,

  // -- Fase 1: per-user progress, groups, sharing, profiles ----------------
  // Each user's FSRS state for a card. Cards are content (shared in groups);
  // progress is personal. direction: 'fwd' = deck direction, 'rev' = reverse.
  `CREATE TABLE IF NOT EXISTS card_progress (
    user_id TEXT NOT NULL,
    card_id TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'fwd',
    fsrs TEXT NOT NULL,
    due TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, card_id, direction)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_progress_card ON card_progress (card_id)`,
  `CREATE INDEX IF NOT EXISTS idx_progress_due ON card_progress (user_id, due)`,
  // Personal extras per card (mnemonic "mi truco").
  `CREATE TABLE IF NOT EXISTS user_card_extras (
    user_id TEXT NOT NULL,
    card_id TEXT NOT NULL,
    mnemonic TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_id, card_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_extras_card ON user_card_extras (card_id)`,
  `CREATE TABLE IF NOT EXISTS groups (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    emoji TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '',
    owner_id TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS group_members (
    group_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at TEXT NOT NULL,
    PRIMARY KEY (group_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_members_user ON group_members (user_id)`,
  `CREATE TABLE IF NOT EXISTS group_invites (
    group_id TEXT NOT NULL,
    email TEXT NOT NULL,
    invited_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (group_id, email)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_invites_email ON group_invites (email)`,
  `CREATE TABLE IF NOT EXISTS deck_shares (
    deck_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    permission TEXT NOT NULL DEFAULT 'view',
    shared_by TEXT NOT NULL,
    shared_at TEXT NOT NULL,
    PRIMARY KEY (deck_id, group_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_shares_group ON deck_shares (group_id)`,
  // Shared decks a user has chosen to study, with their own daily limits.
  `CREATE TABLE IF NOT EXISTS user_decks (
    user_id TEXT NOT NULL,
    deck_id TEXT NOT NULL,
    new_per_day INTEGER NOT NULL DEFAULT 20,
    reviews_per_day INTEGER NOT NULL DEFAULT 200,
    typing_mode INTEGER NOT NULL DEFAULT 0,
    added_at TEXT NOT NULL,
    PRIMARY KEY (user_id, deck_id)
  )`,
  // Deleting a deck removes its user_decks rows by deck_id; the primary key starts with user_id.
  `CREATE INDEX IF NOT EXISTS idx_user_decks_deck ON user_decks (deck_id)`,
  `CREATE TABLE IF NOT EXISTS group_activity (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ref_id TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_activity_group ON group_activity (group_id, created_at)`,
  // One active join code per class (regenerating replaces the row, so the old code stops working at once).
  // expires_at '' = never (expiry_days remembers the choice so a regenerated code gets a fresh window); max_uses 0 = unlimited; restricted 1 = only emails with a pending enrolment may use it.
  `CREATE TABLE IF NOT EXISTS class_join_codes (
    class_id TEXT PRIMARY KEY,
    code TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT NOT NULL DEFAULT '',
    expiry_days INTEGER NOT NULL DEFAULT 0,
    max_uses INTEGER NOT NULL DEFAULT 0,
    uses INTEGER NOT NULL DEFAULT 0,
    restricted INTEGER NOT NULL DEFAULT 0,
    last_used_at TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS idx_join_codes_code ON class_join_codes (code)`,

  // -- Fase 3/4: rounds, chat, class challenges, readings -------------------
  `CREATE TABLE IF NOT EXISTS rounds (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    deck_id TEXT NOT NULL DEFAULT '',
    game_mode TEXT NOT NULL,
    challenge_id TEXT NOT NULL DEFAULT '',
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    cards INTEGER NOT NULL DEFAULT 0,
    correct INTEGER NOT NULL DEFAULT 0,
    xp INTEGER NOT NULL DEFAULT 0,
    best_combo INTEGER NOT NULL DEFAULT 0,
    new_learned INTEGER NOT NULL DEFAULT 0,
    gender_errors INTEGER NOT NULL DEFAULT 0
  )`,
  `CREATE INDEX IF NOT EXISTS idx_rounds_user ON rounds (user_id, ended_at)`,
  `CREATE INDEX IF NOT EXISTS idx_rounds_challenge ON rounds (challenge_id)`,
  // Study sessions in progress, so a round can be continued on another device
  `CREATE TABLE IF NOT EXISTS study_sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    deck_ids TEXT NOT NULL DEFAULT '[]',
    mode TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 10,
    card_ids TEXT NOT NULL DEFAULT '[]',
    position INTEGER NOT NULL DEFAULT 0,
    stats TEXT NOT NULL DEFAULT '{}',
    started_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_study_sessions_user ON study_sessions (user_id, updated_at)`,
  `CREATE TABLE IF NOT EXISTS group_messages (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    body TEXT NOT NULL,
    reply_to TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'text',
    ref_id TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    deleted_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_group ON group_messages (group_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS group_challenges (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    created_by TEXT NOT NULL,
    title TEXT NOT NULL,
    card_ids TEXT NOT NULL,
    game_mode TEXT NOT NULL DEFAULT 'mix',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_challenges_group ON group_challenges (group_id, created_at)`,
  // Teacher announcements (soft-deleted; at most 3 pinned per group, enforced in teacher.ts).
  `CREATE TABLE IF NOT EXISTS group_announcements (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    author_id TEXT NOT NULL,
    body TEXT NOT NULL,
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    deleted_at TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE INDEX IF NOT EXISTS idx_announcements_group ON group_announcements (group_id, created_at)`,
  // A teacher's private markers on a student, shared across all that teacher's classes (never shown to the student).
  `CREATE TABLE IF NOT EXISTS teacher_students (
    teacher_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    level TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    PRIMARY KEY (teacher_id, student_id)
  )`,
  `CREATE TABLE IF NOT EXISTS readings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_readings_user ON readings (user_id, created_at)`,

  // Neural voice audio, generated once per (lang, voice, text) and served from our own origin.
  // hash = sha256 of "lang|voice|normalised text".
  `CREATE TABLE IF NOT EXISTS audio_cache (
    hash TEXT PRIMARY KEY,
    lang TEXT NOT NULL,
    voice TEXT NOT NULL,
    text TEXT NOT NULL,
    mime TEXT NOT NULL,
    bytes BLOB NOT NULL,
    created_at TEXT NOT NULL
  )`,

  // Admin panel: runtime settings (plus the monthly TTS counter) and the audit log.
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS admin_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at TEXT NOT NULL,
    actor TEXT NOT NULL,
    action TEXT NOT NULL,
    target TEXT NOT NULL DEFAULT '',
    detail TEXT NOT NULL DEFAULT ''
  )`,

  // Admin: blocked sign-up attempts (one row per email+reason per 10 minutes, capped per day, kept 90 days)
  // and registration links (only the SHA-256 of the link token is stored).
  `CREATE TABLE IF NOT EXISTS signup_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL,
    reason TEXT NOT NULL,
    ip_hash TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_signup_attempts_created ON signup_attempts (created_at)',
  `CREATE TABLE IF NOT EXISTS signup_links (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    label TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    max_uses INTEGER,
    uses INTEGER NOT NULL DEFAULT 0,
    revoked_at TEXT
  )`,

  // Password recovery by email: only the SHA-256 of the emailed token is stored.
  `CREATE TABLE IF NOT EXISTS password_resets (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT
  )`,

  // Class tests: the questions (with their answers) are a copy, so later changes to the deck do not touch them.
  // closes_at is the end of the due day where the teacher lives, '' = no end.
  `CREATE TABLE IF NOT EXISTS class_tests (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    created_by TEXT NOT NULL,
    title TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'choice',
    questions TEXT NOT NULL,
    due_at TEXT NOT NULL DEFAULT '',
    closes_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_class_tests_group ON class_tests (group_id, created_at)`,
  // One attempt per student. answers = JSON [{ given, points }] in the order of the questions; finished_at '' = started only.
  `CREATE TABLE IF NOT EXISTS class_test_results (
    test_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    answers TEXT NOT NULL DEFAULT '[]',
    points REAL NOT NULL DEFAULT 0,
    total INTEGER NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (test_id, user_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_test_results_user ON class_test_results (user_id)`,

  // Live class game: the phones ask for the state every second or so. q = -1 while people join;
  // started_at / ends_at are milliseconds; phase is lobby, question, reveal or done.
  `CREATE TABLE IF NOT EXISTS live_games (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL,
    host_id TEXT NOT NULL,
    title TEXT NOT NULL,
    questions TEXT NOT NULL,
    seconds INTEGER NOT NULL DEFAULT 20,
    phase TEXT NOT NULL DEFAULT 'lobby',
    q INTEGER NOT NULL DEFAULT -1,
    started_at INTEGER NOT NULL DEFAULT 0,
    ends_at INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_live_games_group ON live_games (group_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS live_players (
    game_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    joined_at TEXT NOT NULL,
    PRIMARY KEY (game_id, user_id)
  )`,
  `CREATE TABLE IF NOT EXISTS live_answers (
    game_id TEXT NOT NULL,
    q INTEGER NOT NULL,
    user_id TEXT NOT NULL,
    choice INTEGER NOT NULL,
    points INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (game_id, q, user_id)
  )`,

  // A teacher's nudge, shown to the student in the app until it is dismissed or done. kind: deck | test.
  `CREATE TABLE IF NOT EXISTS class_reminders (
    student_id TEXT NOT NULL,
    group_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    ref_id TEXT NOT NULL,
    teacher_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    seen_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (student_id, group_id, kind, ref_id)
  )`,
  // What a teacher has emailed: the text and how many people got it, never to whom.
  `CREATE TABLE IF NOT EXISTS teacher_emails (
    id TEXT PRIMARY KEY,
    teacher_id TEXT NOT NULL,
    audience TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    sent INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_teacher_emails ON teacher_emails (teacher_id, created_at)`,

  // Browsers that get notifications (lib/notify.ts). session_hash: only while that session lasts.
  `CREATE TABLE IF NOT EXISTS push_devices (
    endpoint TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    session_hash TEXT NOT NULL,
    time_zone TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_push_devices_user ON push_devices (user_id)`,
  // What each person wants to hear about; daily_day is the last day the study reminder went out.
  `CREATE TABLE IF NOT EXISTS push_prefs (
    user_id TEXT PRIMARY KEY,
    classes INTEGER NOT NULL DEFAULT 1,
    live INTEGER NOT NULL DEFAULT 1,
    daily INTEGER NOT NULL DEFAULT 1,
    hour INTEGER NOT NULL DEFAULT 19,
    daily_day TEXT NOT NULL DEFAULT ''
  )`,
  // Two people who practise on the same days (lib/shared-streaks.ts): one row for each pair, a_id before b_id. The length is
  // never stored. state: asked, no (declined, which whoever asked is not told), on, over; since: the first day that counts.
  `CREATE TABLE IF NOT EXISTS shared_streaks (
    a_id TEXT NOT NULL,
    b_id TEXT NOT NULL,
    asked_by TEXT NOT NULL,
    asked_at TEXT NOT NULL,
    state TEXT NOT NULL,
    since TEXT NOT NULL DEFAULT '',
    time_zone TEXT NOT NULL,
    a_nudged TEXT NOT NULL DEFAULT '',
    b_nudged TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (a_id, b_id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_shared_streaks_b ON shared_streaks (b_id)`,
  // Keys the app makes for itself (lib/web-push.ts).
  `CREATE TABLE IF NOT EXISTS app_keys (
    name TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,

  // The copies made of this database (lib/backup.ts). id = the night (UTC day), or the moment for one made by hand.
  // counts = JSON { table: rows }; ok 1 = fetched back from the storage, opened and complete.
  `CREATE TABLE IF NOT EXISTS backups (
    id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT '',
    tries INTEGER NOT NULL DEFAULT 1,
    ok INTEGER NOT NULL DEFAULT 0,
    file TEXT NOT NULL DEFAULT '',
    bytes INTEGER NOT NULL DEFAULT 0,
    counts TEXT NOT NULL DEFAULT '{}',
    error TEXT NOT NULL DEFAULT ''
  )`,
  // What goes wrong in the app (lib/problems.ts): a row per problem, not per time it happens, and nothing personal.
  `CREATE TABLE IF NOT EXISTS app_problems (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    place TEXT NOT NULL,
    message TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    count INTEGER NOT NULL DEFAULT 1,
    people INTEGER NOT NULL DEFAULT 0,
    first_at TEXT NOT NULL,
    last_at TEXT NOT NULL,
    mailed_at TEXT NOT NULL DEFAULT '',
    solved_at TEXT NOT NULL DEFAULT ''
  )`,
];

/** Additive migrations for databases created by earlier versions. */
const COLUMN_MIGRATIONS: readonly string[] = [
  "ALTER TABLE decks ADD COLUMN new_per_day INTEGER NOT NULL DEFAULT 20",
  "ALTER TABLE decks ADD COLUMN reviews_per_day INTEGER NOT NULL DEFAULT 200",
  "ALTER TABLE decks ADD COLUMN typing_mode INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN fsrs TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN due TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN ui_locale TEXT NOT NULL DEFAULT ''",
  // Fase 1: profiles
  "ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN level TEXT NOT NULL DEFAULT ''",
  // Fase 1: room for the rich word data filled in Fase 2
  "ALTER TABLE cards ADD COLUMN pos TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN lemma TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN family TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN fem_form TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN plural TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN audio_url TEXT NOT NULL DEFAULT ''",
  // Native recording of the Spanish word, credits ("speaker · license") and the last lookup of missing audio
  "ALTER TABLE cards ADD COLUMN audio_url_es TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN audio_credit TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN audio_credit_es TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN audio_checked_at TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN example_fr TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN example_es TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE cards ADD COLUMN false_friend INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN note TEXT NOT NULL DEFAULT ''",
  // Fase 2: when the word data was last completed automatically ('' = pending)
  "ALTER TABLE cards ADD COLUMN enriched_at TEXT NOT NULL DEFAULT ''",
  // Fase 3/4: per-answer game data
  "ALTER TABLE review_logs ADD COLUMN game_mode TEXT NOT NULL DEFAULT 'flip'",
  "ALTER TABLE review_logs ADD COLUMN round_id TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE review_logs ADD COLUMN correct INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE review_logs ADD COLUMN xp INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE review_logs ADD COLUMN counted INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE review_logs ADD COLUMN error_kind TEXT NOT NULL DEFAULT ''",
  // Fase 4: goals and privacy
  "ALTER TABLE users ADD COLUMN daily_goal INTEGER NOT NULL DEFAULT 20",
  "ALTER TABLE users ADD COLUMN show_stats INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE users ADD COLUMN sound_effects INTEGER NOT NULL DEFAULT 1",
  // "Tu perfil" step: NULL = the user still has to see /app/welcome once
  "ALTER TABLE users ADD COLUMN profile_done_at TEXT",
  // Deck identity (emoji, colour key, description) and organisation (pin, archive).
  // Existing decks keep the defaults: no emoji, auto colour, not pinned, not archived.
  "ALTER TABLE decks ADD COLUMN emoji TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE decks ADD COLUMN color TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE decks ADD COLUMN description TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE decks ADD COLUMN pinned_at TEXT",
  "ALTER TABLE decks ADD COLUMN archived_at TEXT",
  // Admin panel: a blocked user keeps the account but cannot sign in (NULL = not blocked).
  "ALTER TABLE users ADD COLUMN blocked_at TEXT",
  // Offline queue: a replayed answer carries a key, so the same answer is never stored twice.
  "ALTER TABLE review_logs ADD COLUMN idem_key TEXT NOT NULL DEFAULT ''",
  // Teacher profile: a global flag set by admins, plus highlighted decks in a group.
  "ALTER TABLE users ADD COLUMN teacher INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE deck_shares ADD COLUMN featured INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE deck_shares ADD COLUMN featured_note TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE deck_shares ADD COLUMN due_at TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE deck_shares ADD COLUMN featured_at TEXT NOT NULL DEFAULT ''",
  // Classes: a group with kind = 'class' plus class metadata.
  "ALTER TABLE groups ADD COLUMN kind TEXT NOT NULL DEFAULT 'group'",
  "ALTER TABLE groups ADD COLUMN level TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN schedule TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN term TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN description TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE groups ADD COLUMN weekly_goal INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE groups ADD COLUMN archived_at TEXT NOT NULL DEFAULT ''",
  // Real names, private: only admins and teachers of the person's classes see them.
  "ALTER TABLE users ADD COLUMN first_name TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN last_name TEXT NOT NULL DEFAULT ''",
  // Folded copies kept in sync on profile save (see user-search.ts); rows with '' are filled lazily.
  "ALTER TABLE users ADD COLUMN nick_key TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN search_fold TEXT NOT NULL DEFAULT ''",
  // Word foundation: the verification rules a card was last checked with (VERIFY_VERSION in
  // articles.ts) and the French facts its article depends on, read from the dictionary.
  "ALTER TABLE cards ADD COLUMN verified_version INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN h_aspire INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN plural_only INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN epicene INTEGER NOT NULL DEFAULT 0",
  // The same two facts of the Spanish or English word: las gafas, el/la turista.
  "ALTER TABLE cards ADD COLUMN other_plural INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE cards ADD COLUMN other_epicene INTEGER NOT NULL DEFAULT 0",
  // A better translation than the one on the card ('' = none), which the owner of the deck may take over.
  "ALTER TABLE cards ADD COLUMN better TEXT NOT NULL DEFAULT ''",
  // Mini readings the learner chose to keep ('' = not saved; only the latest unsaved ones are listed).
  "ALTER TABLE readings ADD COLUMN saved_at TEXT NOT NULL DEFAULT ''",
  // Mini readings from one deck: the deck, grammar focus, level and the deck words used (JSON [{word, form, cardId}]).
  "ALTER TABLE readings ADD COLUMN deck_id TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE readings ADD COLUMN focus TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE readings ADD COLUMN level TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE readings ADD COLUMN used TEXT NOT NULL DEFAULT '[]'",
  // Deck covers: the key of an illustrated cover + badge (src/lib/deck-covers.ts); '' = no cover (the emoji / icon tile stays).
  "ALTER TABLE decks ADD COLUMN cover TEXT NOT NULL DEFAULT ''",
  // Emails from the teachers of their classes (0 = no, thanks). Password emails do not depend on it.
  "ALTER TABLE users ADD COLUMN class_emails INTEGER NOT NULL DEFAULT 1",
  // When somebody dropped a deck of their class ('' = they study it); without a row a class deck is studied (class-decks.ts).
  "ALTER TABLE user_decks ADD COLUMN stopped_at TEXT NOT NULL DEFAULT ''",
  // When they were told what the people of their classes and groups can see of them ('' = not yet, see people.ts).
  "ALTER TABLE users ADD COLUMN people_told_at TEXT NOT NULL DEFAULT ''",
  // Notifications about shared streaks.
  "ALTER TABLE push_prefs ADD COLUMN people INTEGER NOT NULL DEFAULT 1",
  // The languages somebody learns, the one on screen first ("en,fr"; '' = French, see learning.ts), and their own level in
  // the ones other than French ({"en":"B1"}; French stays in users.level).
  "ALTER TABLE users ADD COLUMN learning TEXT NOT NULL DEFAULT ''",
  "ALTER TABLE users ADD COLUMN levels TEXT NOT NULL DEFAULT '{}'",
  // The language a class or group is about, that an answer was given in, and of a mini reading. All there was is French.
  "ALTER TABLE groups ADD COLUMN lang TEXT NOT NULL DEFAULT 'fr'",
  "ALTER TABLE review_logs ADD COLUMN lang TEXT NOT NULL DEFAULT 'fr'",
  "ALTER TABLE readings ADD COLUMN lang TEXT NOT NULL DEFAULT 'fr'",
  // The ready-made deck this one was taken from (kiosk.ts); '' = made by hand.
  "ALTER TABLE decks ADD COLUMN kiosk TEXT NOT NULL DEFAULT ''",
];

/** Indexes that reference migrated columns must be created after the ALTERs. */
const POST_MIGRATION_STATEMENTS: readonly string[] = [
  "CREATE INDEX IF NOT EXISTS idx_cards_due ON cards (user_id, due)",
  "CREATE INDEX IF NOT EXISTS idx_cards_deck_due ON cards (deck_id, due)",
  // Fase 1 data migration (idempotent): progress that used to live on the
  // card row moves to card_progress for the card's owner. The old columns
  // stay in place, unused, so nothing is lost.
  "CREATE INDEX IF NOT EXISTS idx_review_logs_round ON review_logs (round_id)",
  "CREATE INDEX IF NOT EXISTS idx_cards_enriched ON cards (deck_id, enriched_at)",
  // Cards still to verify against the dictionary (the enrichment loop picks them up per deck).
  "CREATE INDEX IF NOT EXISTS idx_cards_verify ON cards (deck_id, verified_version)",
  // Audio retry: a deck's cards by last lookup (audio_checked_at is a migrated column).
  "CREATE INDEX IF NOT EXISTS idx_cards_deck_audio ON cards (deck_id, audio_checked_at, created_at)",
  "CREATE UNIQUE INDEX IF NOT EXISTS idx_review_logs_idem ON review_logs (user_id, idem_key) WHERE idem_key != ''",
  "CREATE INDEX IF NOT EXISTS idx_users_nick_key ON users (nick_key) WHERE nick_key != ''",
  "CREATE INDEX IF NOT EXISTS idx_users_search_pending ON users (email) WHERE search_fold = ''",
  // Cards enriched before the articles fix have no pos and a gender that may come from the wrong
  // Wiktionary entry (dans → "le dans"): enrich them again so pos is set and wrong genders cleared.
  "UPDATE cards SET enriched_at = '' WHERE pos = '' AND enriched_at != '' AND (source_gender != '' OR target_gender != '')",
  "CREATE INDEX IF NOT EXISTS idx_password_resets_user ON password_resets (user_id)",
  // Must stay last: it also runs on its own on every cold start (DATA_MIGRATION).
  `INSERT OR IGNORE INTO card_progress (user_id, card_id, direction, fsrs, due, updated_at)
     SELECT user_id, id, 'fwd', fsrs, due, updated_at FROM cards WHERE fsrs != ''`,
];

export function createDb(): Client {
  const url = process.env.TURSO_DATABASE_URL?.trim() || "file:local.db";
  const authToken = process.env.TURSO_AUTH_TOKEN?.trim();

  if (process.env.VERCEL && !process.env.TURSO_DATABASE_URL) {
    throw new Error("TURSO_DATABASE_URL is not set in the Vercel project settings");
  }

  return createClient({ url, ...(authToken ? { authToken } : {}) });
}

let singleton: Client | null = null;

/** Shared libSQL client (created lazily on first use). */
export function getDb(): Client {
  singleton ??= createDb();
  return singleton;
}

const schemaPromises = new WeakMap<Client, Promise<void>>();

const DATA_MIGRATION = POST_MIGRATION_STATEMENTS[POST_MIGRATION_STATEMENTS.length - 1]!;
const SCHEMA_META_KEY = "schema_hash";

/** Stable 53-bit string hash (cyrb53) of every schema statement, in order. */
export function schemaHash(): string {
  const text = [...SCHEMA_STATEMENTS, ...COLUMN_MIGRATIONS, ...POST_MIGRATION_STATEMENTS].join("\u0000");
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

async function applySchema(client: Client): Promise<void> {
  const hash = schemaHash();
  // One round trip: make sure schema_meta exists and read the stored hash. The first schema
  // statement rides along so the access-list table exists as soon as the call is issued.
  const [, , stored] = await client.batch([
    "CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    SCHEMA_STATEMENTS[0]!,
    { sql: "SELECT value FROM schema_meta WHERE key = ?", args: [SCHEMA_META_KEY] },
  ]);
  if (stored?.rows[0]?.value === hash) {
    // The only statement whose effect depends on data rather than structure: keep it running on
    // every cold start, as before (progress written on card rows by an older deploy moves over).
    await client.execute(DATA_MIGRATION);
    return;
  }

  // Hash mismatch (a deploy changed the schema). Same statements, same order as ever, but sent
  // in a few batches instead of one round trip each (~110 before); every step stays idempotent.
  await client.batch([...SCHEMA_STATEMENTS], "write");
  await addMissingColumns(client);
  await client.batch(
    [
      ...POST_MIGRATION_STATEMENTS,
      {
        sql: "INSERT INTO schema_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        args: [SCHEMA_META_KEY, hash],
      },
    ],
    "write",
  );
}

/** Run the additive ALTERs, only the ones whose column is not there yet (read with PRAGMA table_info). */
async function addMissingColumns(client: Client): Promise<void> {
  const parsed = COLUMN_MIGRATIONS.map((sql) => {
    const match = /^ALTER TABLE (\w+) ADD COLUMN (\w+)/i.exec(sql);
    return { sql, table: match?.[1] ?? "", column: match?.[2] ?? "" };
  });
  const tables = [...new Set(parsed.map((m) => m.table).filter(Boolean))];
  const infos = await client.batch(
    tables.map((table) => `PRAGMA table_info(${table})`),
    "read",
  );
  const existing = new Map<string, Set<string>>();
  tables.forEach((table, i) => existing.set(table, new Set(infos[i]!.rows.map((row) => String(row.name)))));
  const missing = parsed.filter((m) => !m.table || !existing.get(m.table)?.has(m.column));
  if (missing.length === 0) return;
  try {
    await client.batch(
      missing.map((m) => m.sql),
      "write",
    );
  } catch {
    // Another instance added a column in between: fall back to one at a time, ignoring duplicates.
    for (const { sql } of missing) {
      try {
        await client.execute(sql);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!/duplicate column name/i.test(message)) throw error;
      }
    }
  }
}

/** Ensure the schema exists on this client (once per client instance). */
export function ensureSchema(client: Client = getDb()): Promise<void> {
  let promise = schemaPromises.get(client);
  if (!promise) {
    promise = applySchema(client);
    schemaPromises.set(client, promise);
  }
  return promise;
}
