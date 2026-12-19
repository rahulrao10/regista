# Regista

This is the imported Remix UI and local SQLite demo from [daniserrano7/jira-clone](https://github.com/daniserrano7/jira-clone), at commit `51b98bf2c3dd91ad84698741cba03fcbdfc6c9f9`. The import uses the author's permission reported by the Regista project owner. It retains the existing components, routes, theme controls, and board interactions. It uses system fonts, initial avatars, and new artwork placeholders.

## Run locally

From the Regista repository root, run:

```sh
npm ci
cp .env.example .env  # first run only
npm run dev
```

Open `http://127.0.0.1:3000`. If port 3000 is occupied, run `PORT=3001 npm run dev` and open port 3001. The command initializes the demo SQLite database, builds the app, and serves it locally. Rerun it after source changes. Use `npm run check` to check TypeScript.

The SQLite file is local to `src/infrastructure/db/`. Sign-in is a demo identity picker. The [MERN port plan](docs/specs/07_MERN_PORT_PLAN.md) covers the later backend migration.
