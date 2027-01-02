# NPTELPrep

Practise past NPTEL assignments, free and without an account.

**[nptelprep.in](https://nptelprep.in)**

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/home-dark.webp">
  <img src=".github/images/home-light.webp" alt="The home page, with a search box, a list of subjects and courses in each">
</picture>

## What you can do

- **Practise by week.** Every answer is checked as you go.
- **Make a quiz.** Pick the weeks and the number of questions. Exam mode adds a timer.
- **Go back over mistakes.** Questions you got wrong are kept for another try.
- **Study.** Use flashcards, read all the answers for a week, or have them read aloud.
- **Watch lectures** and plan when to study them.

There are over 100,000 questions, and your progress stays in your browser.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/images/phones-dark.webp">
  <img src=".github/images/phones-light.webp" alt="A course, a quiz question and a week of answers on a phone">
</picture>

## Run it on your computer

You need Node 24 or later. It uses a small sample of courses and its own database, so there is nothing to sign up for.

```sh
npm ci
npm run typecheck
node scripts/seed-local.mjs
node scripts/local-db.mjs
```

Leave that running and open a second terminal.

```sh
export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE=postgresql://postgres:local@127.0.0.1:55439/postgres
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Then open <http://127.0.0.1:4173>.

## Contributing

Found a wrong answer? Press the flag beside the question on the site. For anything else, [open an issue](https://github.com/theg1239/NPTELPrep/issues) or send a pull request to `staging`. Before you do, run `npm test`, `npm run lint` and `npm run typecheck`.

It is built with React, TypeScript and Cloudflare Workers. See [how it is deployed](docs/deploying.md).

## Credits

Icons are from [Streamline Plump](https://www.streamlinehq.com) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Formulas on Android are drawn with part of [STIX Two Math](https://github.com/stipub/stixfonts) under the [SIL Open Font License](https://openfontlicense.org). The code is under the [GPL-3.0 licence](LICENSE). NPTELPrep is not run by NPTEL.
