# NPTELPrep

Practise past NPTEL assignments by week or make a quiz with 10, 20, 50 or all questions. Practice checks each answer as you go. Exam allows one minute per question and marks answers at the end.

A course also has flashcards, a reading view, lectures, a planner and discussions. Answers, missed questions, saved lectures and tasks stay in the browser. A previous score alone never fills in a week. The course shows it separately until the first marked answer.

## Run the Worker locally

Use Node 24 or later and npm. The App Router runs through vinext and the Cloudflare Vite plugin. The preview uses local R2 and an in-memory PGlite database. No Google account or Cloudflare deployment is needed.

```sh
npm ci
npm run typecheck
npm run lint
npm test
node scripts/seed-local.mjs
node scripts/local-db.mjs
```

Leave the database running. In another terminal, start the built Worker.

```sh
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres:local@127.0.0.1:55439/postgres
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Run `node scripts/check-worker.mjs` in a third terminal. It checks the fixture pages, private responses, missing courses and materials, and disabled authentication. Use `npm run dev` for Vite development after generating Prisma with `npm run typecheck`.

## Cloudflare configuration

- The Worker is named `nptelprep`. Bind `COURSE_DATA` to R2 bucket `nptelprep-data`. The objects are `catalog.json`, `courses/<code>.json` and `figures/<sha256>.webp` as defined in [the data contract](lib/course-data.ts). The Vite build provides `ASSETS`.
- Bind `HYPERDRIVE` to the existing PostgreSQL database with query caching disabled. Set `HYPERDRIVE_ID` for the production build. The Worker obtains its connection string from Hyperdrive.
- The old database has no migration history in this repository. Apply [the additive SQL](prisma/migrations/20261230000000_add_question_reports/migration.sql) once to the existing schema before enabling reports. The build and deploy scripts never migrate the database.
- By default discussions are read-only and reports are anonymous. To enable sign-in, build with `ENABLE_GOOGLE_AUTH=true` and set Worker secrets `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXTAUTH_URL` and `NEXTAUTH_SECRET`. Keep the existing authentication secret. Register the Google callback at `https://nptelprep.in/api/auth/callback/google`. Local preview reads secret values from ignored `.dev.vars`.
- Set `ENABLE_ADMINS=true` alongside Google auth to require the comma-separated `ADMIN_EMAILS` secret. Set `REQUIRE_AUTH_FOR_REPORTING=true` at build time to restrict reports to signed-in users.
- Public HTML, sitemap and robots responses are cached for one hour per build. Tracking parameters such as `utm_*`, `gclid` and `fbclid` share the clean page URL. Search engines are given `/subjects/<name>`, `/courses/<code>`, its lectures and `/courses/<code>/week/<n>/answers`; `lib/seo.ts` writes their titles, descriptions and structured data, and `app/sitemap.ts` lists them. Quiz pages name the answers page as canonical, and planners, flashcards and discussions are `noindex`. Old addresses redirect in `worker/index.ts`. Page loads made inside the app (RSC requests whose only parameter is `_rsc`) are cached the same way when the reader is signed out, keyed by the router headers the page varies on. Other query parameters, NextAuth sessions, authorization, prefetch and HEAD requests bypass the shared page cache. The Worker removes other cookies before a shared render. Discussions, auth routes and custom quizzes are private.
- Prepare the catalogue with `node scripts/playable-catalog.mjs /path/to/data > .local/catalog.json` before staging it as `catalog.json`. This filters the week lists using the same validation as course pages. With a legacy catalogue the sitemap lists course and section pages but skips practice links, since checking every week at request time would take thousands of R2 reads.
- Search downloads `/course-index.json` on focus. The server renders the first 40 listings and adds 60 for each Show more. Home uses the same page cache as the catalogue. Subject counts include courses with questions and use the first three digits of the course code. The index is public for an hour. Figure URLs use lowercase SHA-256 digests and are immutable.
- `REPORT_LIMIT` allows ten attempts per minute per client IP at each Cloudflare location. New posts and replies share a separate ten-per-minute limit keyed by signed-in user ID. The Worker looks up the course, week and question number in R2 before writing a report.

Work goes to `staging` first. `prod` is what nptelprep.in runs, and releases are deployed from it.

For an authorized release with existing resources and `HYPERDRIVE_ID` exported, run `npm run deploy:worker`. This runs `prisma generate && cf build --mode production && next typegen && node scripts/keep-scripts.mjs && cf deploy --mode production --prebuilt --no-provision`. `keep-scripts.mjs` first copies the build's scripts and styles to the R2 bucket under `_next/static/`. The Worker serves them from there when a build does not have a file, so open tabs and cities that are still updating keep working. The deploy also attaches the domains listed in `cloudflare.config.ts`. A new domain must have no DNS record of its own first.

## Assets

The interface uses [Streamline Plump](https://www.streamlinehq.com) icons under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), plus hand-drawn marks. The browser uses native dialogs, controls and speech synthesis. KaTeX renders formulas as MathML on the server.
