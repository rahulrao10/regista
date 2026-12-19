# Jira Clone Reference Baseline

G0 reviewed `daniserrano7/jira-clone` at `51b98bf2c3dd91ad84698741cba03fcbdfc6c9f9`. The local checkout has a modified `package.json` and an npm lockfile outside Git. The local lockfile resolves React 18.3.1, Remix 1.19.3, Prisma 4.16.2, TypeScript 4.9.5, Tailwind 3.4.19, and Playwright 1.66.1. Those versions describe the reference environment.

The original reference has no tracked license or notice file and includes third-party fonts and character avatars. The project later received permission for the UI source and imported it as the [main Regista UI](../README.md) with substitute assets. The reference SQLite database contains four projects, eight issues, and five comments. Start MongoDB with fresh data as agreed in the [MERN port plan](specs/07_MERN_PORT_PLAN.md).

## Behavior map

| Reference behavior | Regista task |
|---|---|
| Demo user picker starts a cookie session and redirects to the project list. | UI-101 builds the fixture entry and project shell. BE-202 implements invite-only sign-in and Express-managed sessions. |
| Nested Remix routes show a project board and a deep-linked issue drawer. | UI-103 builds issue creation, detail, editing, and comments. UI-104 builds board navigation, drag and drop, and keyboard moves. |
| Board actions write through Prisma and the process-local emitter prompts a refresh. | UI-102 supplies one shared fixture store. BE-204 and BE-205 move issue writes to Express and cross-session refresh to scoped SSE. |
| Overview analytics and backlog have no usable reference implementation. | UI-105 and UI-106 build List and Overview from canonical issue data. |

## Validation

Ran the existing Remix build in-process with a disposable SQLite copy. Verified that anonymous access to Projects redirects, demo sign-in sets a session, and the authenticated Projects, Board, and deep-linked Issue routes return HTTP 200. The sandbox denied loopback listening, so browser interactions and cross-tab updates remain source-inspected only. The original SQLite database and Jira clone source were left intact.
