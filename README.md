# Pmsalad

**Execution intelligence for teams.** Stop guessing what's blocking your team: Pmsalad maps dependencies, surfaces blockers, and keeps every project moving, with AI built in.

This repository is the **Pmsalad web app frontend**, built with React, Vite and Tailwind CSS.

---

## What it does

Pmsalad gives small and growing teams the kind of project visibility that usually needs expensive enterprise tools.

### Execution
- **Execution map**: a visual dependency graph of projects and tasks (built on React Flow) that shows what depends on what and where work is stuck
- **Projects**: project pages with PRD, OKR, content and ticket tabs
- **Kanban board** and **Gantt timeline** views
- **My tasks**: a personal task list with a task drawer and @mentions

### Workflow
- **Approvals**: document approval workflows with human-in-the-loop review
- **Escalations**: route blockers to the right person
- **Meetings**: extract action items from meetings and search past meetings

### Intelligence (AI)
- **Org AI assistant**: chat with an assistant that knows your workspace
- **Insights and narratives**: plain-language summaries of what's happening and what's at risk
- **OKR planning, OKR weights and quarterly planning**: tie day-to-day work to key results
- **Standup generator** and **wiki drafting**
- **Whiteboard interpretation**: turn a whiteboard photo into structured work

### People and sales
- **Org chart** and **OKR impact** per person
- **Sales pipeline**: campaigns, contacts and conversion metrics (win rate, average deal size, sales cycle length)

### Platform
- Workspaces with roles and role-based route guards
- Sign up, log in, team invites and onboarding
- Audit log, notifications, command palette, and idle-session auto logout

---

## Tech stack

| Area | Library |
| --- | --- |
| UI | React 18, Tailwind CSS, lucide-react icons |
| Routing | React Router 6 |
| Data fetching | TanStack Query 5 |
| Dependency graph | @xyflow/react (React Flow) |
| Charts | Recharts |
| Build | Vite 5 |

---

## Getting started

### Requirements
- Node.js 18 or newer
- npm
- A running Pmsalad backend API (by default the app expects it at `http://localhost:3001`)

### Install and run

```bash
git clone https://github.com/dip-six042/pmsalad-f.git
cd pmsalad-f
npm install
npm run dev
```

The app runs at **http://localhost:5173**.

### Build for production

```bash
npm run build
```

The production files are written to `dist/`.

---

## Configuration

Create a `.env` file in the project root if you need to change the defaults:

| Variable | What it does | Default |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Base URL of the backend API. Leave it empty in development to use the Vite proxy. | empty (uses the proxy) |
| `VITE_PROXY_TARGET` | Where the dev server proxies `/api`, `/auth` and `/onboarding` | `http://localhost:3001` |
| `VITE_IDLE_LOGOUT_MINUTES` | Minutes of inactivity before automatic sign-out. Set it to `0` to turn this off. | `30` |

---

## Project structure

```
src/
  pages/        Screens (execution map, projects, approvals, OKRs, AI tools, ...)
  components/   Shared UI: modals, drawers, sidebar, topbar, Gantt bars, ...
  hooks/        Workspace scope, persona and terminology hooks
  lib/          API client
  data/         Client-side storage helpers
public/         Logos and static images
```

---

## Status

Pmsalad is in **active, early-stage development**. The frontend is open source here. The backend API is not public yet and is being prepared for open-sourcing, so for now you'll need a compatible backend to use the app end to end.

## Contributing

Issues and pull requests are welcome. For anything bigger than a small fix, please open an issue first so we can agree on the approach.

## License

[MIT](LICENSE) © 2026 Chukwuebuka George Ofoma

## Author

Built by **Chukwuebuka George Ofoma** ([@dip-six042](https://github.com/dip-six042)) in Jos, Nigeria · [dipsix.com](https://dipsix.com)
