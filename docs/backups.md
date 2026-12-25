# Backups, and what happens when something breaks

## Every night

- Around 4 in the morning in Spain (from 02:00 UTC) the app copies its whole database into one
  file and keeps it in a private storage at Vercel. The database itself lives at another company, Turso.
- The app then fetches that file back, opens it and counts every table. Only a file that opens and
  has every row counts as a copy.
- If it fails, the app tries again an hour later. After three failed tries, or when a copy has far
  less in it than the night before, the superuser gets an email.
- The storage deletes each file by itself after 30 days. Nothing in the app can delete or replace one.
- *Admin → Status* shows the last copy. **Make a copy now** makes one more, for example before a big change.

**What is in a copy:** everything people made — accounts, decks, cards, progress, groups, chats.
Left out are the dictionary answers, the voice clips and the counters of failed logins, which the app
fills again by itself.

**A copy is private.** It holds names, emails, chats and (scrambled) passwords. Do not send one by
email or chat, and delete the ones you download once you are done with them.

## Going back to a copy

Nothing here touches the database in use until step 5, and even then it stays where it is.

1. **Get the file.** Vercel → project *mots* → *Storage* → the store → folder `copies` → the night you want.
2. **Look into it.** This only reads the file and lists what is in it:

   ```powershell
   node scripts/restore-copy.mjs mots-2026-12-25-020312.db.gz
   ```

3. **Make a new, empty database** at https://app.turso.tech, in Frankfurt (`aws-eu-central-1`) like
   the first one, and take its URL and a token from its *Connect* panel.
4. **Fill it.** The script refuses a database that already has something in it:

   ```powershell
   $env:TARGET_AUTH_TOKEN = "…"
   node scripts/restore-copy.mjs mots-2026-12-25-020312.db.gz libsql://….turso.io
   ```

5. **Point the app at it.** Vercel → *Settings → Environment Variables* → put the new values in
   `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`, then *Redeploy*.
6. Open the app and look around. Delete the old database only once you are sure.

What people did after the copy was made is not in it. If only one deck or one person is missing, do not
go back with everything: put the copy in a file (`node scripts/restore-copy.mjs <copy> restored.db`)
and take from there what is missing.

For a mistake of the last 24 hours, Turso has a restore of its own that goes to the minute (free plan:
one day; it also makes a new database): https://docs.turso.tech/features/point-in-time-recovery

## Turning the backups on

Vercel → project *mots* → *Storage* → *Create* → *Blob*, access **Private**, region Frankfurt, connected
to the project. Vercel adds the setting the app needs (`BLOB_STORE_ID` or `BLOB_READ_WRITE_TOKEN`); it
counts from the next deployment. Without a store there are no copies, and *Admin → Status* says so.

The free storage holds 1 GB, so thirty copies fit while each is under 33 MB (*Admin → Status* shows the
size of the last one; half a million rows come to about 45 MB). If it ever fills up, the copies fail and
the superuser gets the email.

## When something breaks

- **An error in the app**, on the server or in somebody's browser, is written down once per problem and
  sent to the superuser (`MOTS_SUPERUSER_EMAIL`) by email: one email per problem, another only a week later
  or when a problem marked as solved comes back, and never more than eight a day. An error on one single phone,
  or a dictionary that fails to answer now and then, is only written down. Addresses, codes and
  ids are cut out before anything is kept.
- *Admin → Status* lists what is still open. **Copy details** gives the technical text to whoever
  fixes it; **Solved** takes it off the list. A problem that has not come back in 60 days leaves by itself.
- **The whole site down:** GitHub opens https://mesmots.app/api/health every half hour
  (`.github/workflows/uptime.yml`) and, once a day, checks that the nightly copies are not late. When a
  check fails, GitHub emails the person who last changed that file's schedule, if their GitHub account
  sends emails for Actions (*Settings → Notifications → Actions*). To see one, open *Actions → Is Mots
  working? → Run workflow* and put a wrong address. After 60 days without activity in the repository GitHub
  switches the check off: the same page has the button to turn it on again.
