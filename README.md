<p align="center"> 
  <img src="https://github.com/user-attachments/assets/1ce4beee-55f9-4259-866d-972085985d79" alt="NPTELPrep Logo">
</p>

<p align="center">
  Master your NPTEL courses with interactive quizzes, study materials, and a comprehensive learning experience
</p>

---

## About NPTELPrep

NPTELPrep ([nptelprep.in](https://nptelprep.in)) is a modern, feature-rich educational platform designed specifically for students taking NPTEL courses. Our mission is to provide learners with a comprehensive study environment that goes beyond traditional learning methods, offering interactive quizzes, organized study materials, video lectures, and community features.

### Core Features

- **Interactive Quiz Platform**: Practice with multiple quiz formats tailored to different learning needs
- **Study Materials Repository**: Access lecture notes and supplementary resources
- **Video Lecture Portal**: Watch and organize course video content
- **Discussion Forums**: Engage with other learners and share knowledge
- **Study Planner**: Create personalized study schedules
- **Progress Tracking**: Monitor your learning journey with detailed analytics

## Quiz Features

Our quiz platform offers several specialized modes to enhance your learning experience:

- **Practice Mode**: Unlimited time with all questions at your own pace
- **Timed Quiz**: Set your preferred time limit and question count
- **Quick Review**: 10-question quizzes with a 5-minute limit
- **Weekly Quiz**: Focus on specific course weeks that you select
- **Progress Test**: Focus on questions you've previously struggled with

### Learning Tools

NPTELPrep includes powerful learning tools to help you maximize your study sessions:

- **Text-to-Speech**: Audio readout of questions for auditory learners
- **Flashcard Mode**: Review key concepts in a flashcard format

and so much more!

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
- Public HTML, sitemap and robots responses are cached for one hour per build. Tracking parameters such as `utm_*`, `gclid` and `fbclid` share the clean page URL. Other query parameters, NextAuth sessions, authorization, prefetch, HEAD and RSC requests bypass the shared page cache. The Worker removes other cookies before a shared render. Discussions, auth routes and random quizzes are private.
- Search downloads `/course-index.json` on focus. Sorting or paging beyond the first nine courses also loads it. The index is public for an hour. Figure URLs use lowercase SHA-256 digests and are immutable.
- `REPORT_LIMIT` allows ten attempts per minute per client IP at each Cloudflare location. The Worker looks up the course, week and question number in R2 before writing a report.

For an authorized release with existing resources and `HYPERDRIVE_ID` exported, run `npm run deploy:worker`. This runs `prisma generate && cf build --mode production && next typegen && cf deploy --mode production --prebuilt --no-provision`. Configure the custom domain separately.

## Project Structure

```
├── app/
│   ├── api/              # API routes
│   ├── about/            # About page
│   ├── courses/          # Course pages and features
│   │   └── [course_code]/# Dynamic course routes
│   │       ├── discussions/  # Course discussions
│   │       ├── materials/    # Study materials
│   │       ├── practice/     # Practice sessions
│   │       ├── quiz/         # Quiz features
│   │       ├── study-planner/# Study planning tools
│   │       └── videos/       # Video lectures
├── components/           # React components
│   └── ui/               # UI components
├── lib/                  # Utility functions and actions
├── prisma/               # Prisma schema and migrations
├── public/               # Static assets
└── types/                # TypeScript type definitions
```

## Contributing

We welcome contributions from the community! Whether it's adding new features, fixing bugs, or improving documentation, your help makes NPTELPrep better for everyone.

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/new-feature`)
3. Commit your changes (`git commit -m 'Add a cool new feature'`)
4. Push to the branch (`git push origin feature/newfeature`)
5. Open a Pull Request

## Issues

If you notice any bugs or would like to suggest feature improvements, open an issue.

---

<p align="center">
  Made with ❤️ for NPTEL learners
</p>
