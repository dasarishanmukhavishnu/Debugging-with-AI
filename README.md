# TaskFlow Codebase Detective

TaskFlow is a small task and project management application built as a codebase investigation and debugging exercise. It includes a React/Vite client and an Express/Mongoose API, along with regression tests and an issue register documenting confirmed bugs, missing workflows, security findings, and performance findings.

> **Project status:** This repository is a local training/demo application, not a production-hardened hosted service. See [Production deployment considerations](#production-deployment-considerations) before exposing it to users or the public internet.

## What the application does

- Register and sign in with a JWT-backed account.
- Create, edit, list, and delete projects.
- Create tasks in accessible projects, assign them, update their status, and delete them.
- View and add comments on tasks.
- View task totals and status statistics on the dashboard.
- Restore a saved session after a browser reload and clear invalid sessions.

The issue register at [`docs/STUDENT_ISSUE_TEMPLATE.md`](docs/STUDENT_ISSUE_TEMPLATE.md) records the investigation outcomes and implemented remediations. The verification checklist is in [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md).

## Technology

| Area | Stack |
| --- | --- |
| Client | React 18, React Router, Axios, Vite 5 |
| API | Node.js, Express 4 |
| Persistence | MongoDB with Mongoose 8 |
| Authentication | bcrypt password hashing and signed JWT bearer tokens |
| Tests | Node.js built-in test runner (`node:test`) |

## Requirements

- Node.js 18 or newer and npm.
- MongoDB available locally or through a MongoDB connection URI.

## Local development

Run commands in separate terminals from the repository root.

### 1. Configure the API

```bash
cd server
npm install
cp .env.example .env
```

Set the values in `server/.env` for your local environment:

| Variable | Purpose | Example for local development |
| --- | --- | --- |
| `PORT` | Express listening port | `5000` |
| `MONGO_URI` | MongoDB connection string | `mongodb://127.0.0.1:27017/taskflow_training` |
| `JWT_SECRET` | Secret used to sign and verify JWTs | Generate a private, random secret; do not use the example value |
| `CLIENT_URL` | Allowed browser origin for CORS | `http://localhost:5173` |

The server fails during startup if `JWT_SECRET` is missing. Keep `.env` files and real secrets out of version control.

Start the API:

```bash
npm run dev
```

The API listens on port `5000` by default. Check readiness with:

```bash
curl http://localhost:5000/api/health
```

Expected response:

```json
{"status":"ok"}
```

### 2. Start the client

In another terminal:

```bash
cd client
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

The Axios base URL is currently `http://localhost:5000/api` in `client/src/api.js`. This is appropriate for the included local development setup; configure the client API URL for the target environment before building a deployment.

### 3. Optional sample data

To load the training accounts and sample workspace:

```bash
cd server
npm run seed
```

> **Warning:** The seed script deletes all existing users, projects, tasks, and comments in the database referenced by `MONGO_URI` before inserting demo data. Use only a disposable local training database.

The seeded credentials are:

| Role | Email | Password |
| --- | --- | --- |
| Admin | `admin@taskflow.local` | `Admin123!` |
| Member | `member@taskflow.local` | `Member123!` |
| Member | `member2@taskflow.local` | `Member123!` |

These are demo credentials only. Never reuse them in a deployed environment.

## API overview

All API routes are under `/api`. Project, task, and dashboard endpoints require an `Authorization: Bearer <token>` header. Obtain a token by registering or logging in.

| Method | Route | Access | Purpose |
| --- | --- | --- | --- |
| `POST` | `/api/auth/register` | Public | Register and receive a token |
| `POST` | `/api/auth/login` | Public | Authenticate and receive a token |
| `GET` | `/api/health` | Public | Health/readiness response |
| `GET` | `/api/projects` | Authenticated | List projects accessible to the user |
| `POST` | `/api/projects` | Authenticated | Create a project |
| `PUT` | `/api/projects/:id` | Authenticated | Update an accessible project |
| `DELETE` | `/api/projects/:id` | Authenticated | Delete a project and its tasks/comments |
| `GET` | `/api/tasks` | Authenticated | List accessible tasks; supports `project`, `status`, and `search` query filters |
| `POST` | `/api/tasks` | Authenticated | Create a task |
| `PUT` | `/api/tasks/:id` | Authenticated | Update an accessible task |
| `DELETE` | `/api/tasks/:id` | Authenticated | Delete an accessible task and its comments |
| `GET` | `/api/tasks/:id/comments` | Authenticated | List comments for an accessible task |
| `POST` | `/api/tasks/:id/comments` | Authenticated | Add a comment to an accessible task |
| `GET` | `/api/dashboard` | Authenticated | Get task statistics |

Task creation accepts a JSON body such as:

```json
{
  "title": "Review the release checklist",
  "project": "<accessible-project-id>",
  "assignee": "<optional-project-member-id>"
}
```

The `project` field is required. `assignee` is optional and, when provided, must identify an existing project member. Task status values are `todo`, `in-progress`, and `done`.

## Project structure

```text
client/
  src/
    App.jsx              Main application, auth, dashboard, and UI flows
    api.js               Axios client and browser session handling
    styles.css           Application styles
  tests/
    session.test.js      Client session and JSX import regressions
server/
  src/
    controllers/         Authentication, project, task, and dashboard logic
    middleware/          JWT authentication
    models/              Mongoose schemas and indexes
    routes/              Express API routes
    server.js            Application configuration and startup
  tests/
    regression.test.js   Controller, security, and data integrity regressions
docs/
  STUDENT_ISSUE_TEMPLATE.md  Confirmed issue register
  SUBMISSION_CHECKLIST.md    Verification evidence and completion checklist
```

## Tests and build

Run the backend regression suite:

```bash
cd server
npm test
```

Run the client tests and production build:

```bash
cd client
node --test
npm run build
```

The client production bundle is emitted to `client/dist/`. The source of record for current verification results is [`docs/SUBMISSION_CHECKLIST.md`](docs/SUBMISSION_CHECKLIST.md).

## Debugging workflow

When investigating a defect:

1. Reproduce the behavior and record the precise screen, route, payload, and response.
2. Trace the UI event through the client handler and API request to the Express route, controller, and Mongoose schema/query.
3. Identify the root cause and affected call sites before changing code; do not patch only the visible symptom.
4. Add a focused `node:test` regression that fails before the fix and covers the relevant boundary or invalid input.
5. Apply the smallest safe change, preserving API contracts unless the contract itself is faulty.
6. Run the verification commands for each changed area and record actual output in the issue register/checklist.
7. Check authorization, relationship integrity, query bounds, input handling, and error visibility when the change touches those paths.

See [`AGENTS.md`](AGENTS.md) for the repository’s incident and remediation runbook.

## Security and operational notes

- Access to projects, tasks, and comments is scoped to the authenticated user’s project ownership or membership.
- Passwords are hashed; authentication uses signed bearer tokens. Use a unique, high-entropy `JWT_SECRET` and protect it as a secret.
- Keep CORS origins restricted to trusted application origins through `CLIENT_URL`.
- Do not expose database connection strings, user data, or `.env` files in logs or source control.
- The seed command is destructive. Do not point it at a shared or production database.

## Production deployment considerations

This repository is intended for local development and debugging practice. Before production use, at minimum:

- Make the API base URL environment-configurable in the frontend and build against the intended API origin.
- Deploy behind HTTPS and configure trusted CORS origins, secure headers, rate limiting, and appropriate request-size limits.
- Use managed secret storage for `JWT_SECRET` and database credentials; replace demo credentials and data.
- Review authentication/session lifecycle, monitoring, backups, database indexes/migrations, and operational recovery procedures for the deployment.
- Run the full verification suite against the deployment configuration and perform an independent security review.

No hosted production deployment or production service-level guarantee is provided by this project.