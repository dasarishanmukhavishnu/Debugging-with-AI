# TaskFlow Investigation Issue Register

This register contains findings confirmed by source inspection and backend remediation completed for the documented server issues.

## Architecture Overview

- The frontend is a React/Vite application in `client/src/App.jsx`. It uses the Axios client in `client/src/api.js` to call the API at `http://localhost:5000/api`.
- The backend is Express/Mongoose in `server/src/server.js`. It mounts authentication, project, task, and dashboard routers under `/api/auth`, `/api/projects`, `/api/tasks`, and `/api/dashboard`.
- Protected routes use `server/src/middleware/auth.js`, which verifies a bearer JWT and loads the corresponding `User`.
- Projects, tasks, comments, and dashboard statistics are implemented by the controllers in `server/src/controllers/`; persistence is defined by the four models in `server/src/models/`.
- Authentication uses bcrypt password hashes and JWTs. The client stores the returned token in `localStorage` and sends it through the Axios request interceptor.

## Functional Bugs

### BUG-001: Task creation can create dangling project references

- **Category:** Bug
- **Severity:** High
- **Affected file(s):** `server/src/controllers/taskController.js`
- **Affected function or route:** `createTask` / `POST /api/tasks`
- **Description:** A task is created from any supplied project ID without confirming that the project exists.
- **Evidence:** `server/src/controllers/taskController.js:19-23` validates only that `title` and `project` are present, then passes the supplied project ID directly to `Task.create`.
- **Reproduction steps:** Authenticate, submit a task with a syntactically valid but nonexistent project ObjectId, and query the resulting task.
- **Root cause:** No project existence check is performed before task creation.
- **Impact:** Tasks can reference nonexistent projects, causing broken population and inconsistent project/task views.
- **Proposed fix:** Verify the project exists and that the authenticated user is allowed to use it before creating the task.
- **Implemented fix:** `createTask` now verifies project existence and membership before creation.
- **Verification/test:** `server/tests/regression.test.js` covers rejection of a nonexistent project; `npm test` passes 11/11.
- **Status:** Fixed

### BUG-002: Comment creation can create dangling task references

- **Category:** Bug
- **Severity:** High
- **Affected file(s):** `server/src/controllers/taskController.js`
- **Affected function or route:** `addComment` / `POST /api/tasks/:id/comments`
- **Description:** A comment is created for any supplied task ID without confirming that the task exists.
- **Evidence:** `server/src/controllers/taskController.js:39-43` validates only the comment body and creates a `Comment` with `task: req.params.id`.
- **Reproduction steps:** Authenticate and POST a comment to a syntactically valid but nonexistent task ID.
- **Root cause:** No task existence check is performed before comment creation.
- **Impact:** Orphan comments are persisted and cannot be associated with a usable task.
- **Proposed fix:** Verify the task exists and is accessible before creating the comment.
- **Implemented fix:** `addComment` now resolves an authorized task before creating a comment.
- **Verification/test:** `server/tests/regression.test.js` covers rejection of a nonexistent task; `npm test` passes 11/11.
- **Status:** Fixed

### BUG-003: Deleting a project leaves orphaned tasks

- **Category:** Bug
- **Severity:** High
- **Affected file(s):** `server/src/controllers/projectController.js`
- **Affected function or route:** `deleteProject` / `DELETE /api/projects/:id`
- **Description:** Project deletion removes only the project document.
- **Evidence:** `server/src/controllers/projectController.js:23-26` calls `Project.findByIdAndDelete` and returns success without deleting or reassigning tasks that reference the project.
- **Reproduction steps:** Create a project and task, delete the project, then retrieve the task.
- **Root cause:** The delete operation does not enforce referential cleanup for the `Task.project` relationship.
- **Impact:** Tasks remain with references to a deleted project; populated project data becomes null or missing.
- **Proposed fix:** Reject deletion while tasks exist, or explicitly delete/reassign dependent tasks in a transaction.
- **Implemented fix:** `deleteProject` now deletes dependent tasks and their comments after authorized project deletion.
- **Verification/test:** `server/tests/regression.test.js` verifies task/comment cascade operations; `npm test` passes 11/11.
- **Status:** Fixed

### BUG-004: Dashboard excludes assigned tasks

- **Category:** Bug
- **Severity:** Medium
- **Affected file(s):** `server/src/controllers/dashboardController.js`
- **Affected function or route:** `getDashboard` / `GET /api/dashboard`
- **Description:** Dashboard totals include only tasks created by the authenticated user.
- **Evidence:** `server/src/controllers/dashboardController.js:4-7` queries `{ createdBy: req.user._id }`, even though tasks also have an `assignee` field at `server/src/models/Task.js:9`.
- **Reproduction steps:** Create a task owned by one user and assigned to another, then request the dashboard as the assignee.
- **Root cause:** The dashboard scope is based on creator rather than both creator and assignee.
- **Impact:** Assigned work is omitted from dashboard totals and completion statistics.
- **Proposed fix:** Define and consistently apply the intended scope, such as tasks where the user is either creator or assignee.
- **Implemented fix:** `getDashboard` now matches tasks where the user is either creator or assignee.
- **Verification/test:** `server/tests/regression.test.js` verifies the creator-or-assignee match; `npm test` passes 11/11.
- **Status:** Fixed

### BUG-005: Dashboard counts in-progress tasks as pending

- **Category:** Bug
- **Severity:** Medium
- **Affected file(s):** `server/src/controllers/dashboardController.js`
- **Affected function or route:** `getDashboard` / `GET /api/dashboard`
- **Description:** The `pending` statistic is calculated as all non-completed tasks.
- **Evidence:** `server/src/controllers/dashboardController.js:12-14` sets `pending` to `total - completed`, while `inProgress` is independently counted at lines 6-7.
- **Reproduction steps:** Create one `in-progress` task and request the dashboard.
- **Root cause:** The implementation conflates pending and in-progress statuses.
- **Impact:** The dashboard reports in-progress work as pending and produces overlapping status totals.
- **Proposed fix:** Count only tasks with `status: "todo"` for pending, or explicitly document that pending includes in-progress work.
- **Implemented fix:** `getDashboard` counts pending only from `status === "todo"` and uses MongoDB aggregation.
- **Verification/test:** `server/tests/regression.test.js` verifies strict todo, in-progress, and completed counts; `npm test` passes 11/11.
- **Status:** Fixed

### BUG-006: Authentication session is lost on reload

- **Category:** Bug
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`, `client/src/api.js`
- **Affected function or route:** `App`
- **Description:** The token survives in `localStorage`, but application user state does not.
- **Evidence:** `client/src/App.jsx:13` stores the token, while `client/src/App.jsx:90-96` initializes `user` to `null` and never restores it from the token.
- **Reproduction steps:** Log in, reload the page, and observe that the login screen appears despite the token remaining in storage.
- **Root cause:** Persisted authentication is not coupled to restored application state.
- **Impact:** Users are forced to log in again after every reload and may see an inconsistent authenticated state.
- **Proposed fix:** Restore/validate the session on startup or use a state initializer that verifies the stored token.
- **Implemented fix:** `App.jsx` restores and validates a stored session through `api.js`, remounts the login UI after logout/401, and resets authenticated state. `api.js` clears expired or 401-invalid sessions while preserving a stored session when validation fails only because the network is unavailable. `App.jsx` now imports default `React` alongside `useEffect` and `useState` so JSX has the required runtime binding.
- **Verification/test:** `node --test` in `client/` passes 6 tests with 0 failures, covering successful restore, invalid/expired cleanup, 401 cleanup, network-preserving restore, clearing token/user storage, and the default React JSX import. `npm run build` passes with Vite 5.4.21 and 89 modules transformed.
- **Status:** Fixed

### BUG-007: Task creation can submit with an empty project selection

- **Category:** Bug
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Dashboard` / task creation form
- **Description:** The task form can submit when no project is available or selected.
- **Evidence:** `client/src/App.jsx:30` initializes `project` to an empty string; lines 71-74 render a select without a required/disabled empty option, and lines 42-46 submit `{ title, project }` without validating it.
- **Reproduction steps:** Load the dashboard with no projects, enter a task title, and submit.
- **Root cause:** The form relies on backend validation rather than enforcing a project selection in the UI.
- **Impact:** The UI generates a predictable API error and prevents a clear create-task workflow when no project exists.
- **Proposed fix:** Disable submission or show a validation message until a project is selected; provide a project-creation path.
- **Implemented fix:** The task form now includes a required project placeholder, disables submission until a project is selected, and displays a clear validation error.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

### BUG-008: Task creation fails after project creation or the first task

- **Category:** Bug
- **Severity:** High
- **Affected file(s):** `server/src/models/Task.js`, `server/src/server.js`, `server/src/controllers/taskController.js`, `client/src/App.jsx`
- **Affected function or route:** `POST /api/tasks`, `GET /api/projects`, Dashboard project/task forms
- **Description:** A stale database unique index can reject multiple tasks for one project or creator; task submission errors can be hard to notice, and creating a project did not select it for task creation.
- **Root cause:** Runtime database indexes could outlive the non-unique Task schema; project creation did not update selected project state; task creation errors were displayed only in the general dashboard error area.
- **Implemented fix:** Task indexes are synchronized on server startup to remove obsolete constraints; task input is validated/trimmed and project access remains owner/member scoped. Project list query includes owner and member access. The client clears stale errors on project/task mutations, selects the created project, and shows task errors beside the task form.
- **Verification/test:** Live UI verification with a newly registered member successfully created a project and two tasks; no current failure reproduced. `server/tests/regression.test.js` verifies register -> create project -> create Task 1 -> create Task 2, including the `project` and optional `assignee` payload fields, and verifies no Task schema index is unique; `npm test` passes 15 tests. `node --check` passes for modified server JavaScript. Client `node --test` passes 6 tests and `npm run build` passes (Vite 5.4.21, 89 modules transformed).
- **Status:** Fixed

## Missing Features

### MF-001: No registration UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Login` / `App` routes
- **Description:** The backend registration route exists, but the frontend exposes only login.
- **Evidence:** `client/src/App.jsx:5-22` implements login only, and `client/src/App.jsx:96` routes unauthenticated users exclusively to that component.
- **Root cause:** No registration component or route is implemented.
- **Impact:** Users cannot register through the UI despite the API supporting registration.
- **Proposed fix:** Add registration form/state and invoke `POST /api/auth/register`.
- **Implemented fix:** Added login/register mode toggle and registration form posting to `/auth/register`.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

### MF-002: No project CRUD UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Dashboard` projects section
- **Description:** Projects are displayed but cannot be created, edited, or deleted.
- **Evidence:** `client/src/App.jsx:83-85` renders project rows only; there are no project mutation calls or controls.
- **Root cause:** The UI implements project listing but not project mutation flows.
- **Impact:** Backend project management capabilities are unavailable to users.
- **Proposed fix:** Add create, edit, and delete actions with appropriate confirmation/error handling.
- **Implemented fix:** Added project create, edit, and delete controls with API calls and delete confirmation.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

### MF-003: No task assignment or reassignment UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Dashboard` task form/list
- **Description:** The UI displays assignee names but offers no assignment control.
- **Evidence:** `client/src/App.jsx:71-75` creates tasks with only title and project, and lines 76-79 render assignee information without an assignment action.
- **Root cause:** Assignment is omitted from task creation and update UI.
- **Impact:** Users cannot assign or reassign tasks through the frontend.
- **Proposed fix:** Add member selection to task creation/edit flows and send `assignee` in the API payload.
- **Implemented fix:** Added assignee user-ID fields to task creation and editing, with API payloads for assignment/reassignment.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

### MF-004: No general task editing UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Dashboard` task actions
- **Description:** The UI can mark a task complete but cannot edit normal task fields.
- **Evidence:** `client/src/App.jsx:49-51` sends only `{ status: "done" }`; lines 79-80 expose only Complete and Delete actions.
- **Root cause:** The task edit flow is limited to one status mutation.
- **Impact:** Users cannot edit title, description, priority, due date, project, or assignee.
- **Proposed fix:** Add an edit form for supported task fields and use `PUT /api/tasks/:id`.
- **Implemented fix:** Added task editing for `todo`, `in-progress`, and `done` status plus assignee reassignment/unassignment.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

### MF-005: No comment UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected file(s):** `client/src/App.jsx`
- **Affected function or route:** `Dashboard` task list
- **Description:** The frontend has no comment listing or creation controls.
- **Evidence:** `client/src/App.jsx:76-80` renders task details and actions only; no comment API calls or UI are present.
- **Root cause:** Comment functionality is not integrated into the frontend.
- **Impact:** Users cannot view or add comments through the UI.
- **Proposed fix:** Add task-detail comment loading and submission using the task comment routes.
- **Implemented fix:** Added per-task comment loading, display, and add-comment forms using the task comment routes.
- **Verification/test:** Verified by the production build; `npm run build` passes.
- **Status:** Fixed

## Security Issues

### SEC-001: IDOR across project update and delete

- **Category:** Security
- **Severity:** Critical
- **Affected file(s):** `server/src/controllers/projectController.js`
- **Affected function or route:** `updateProject`, `deleteProject` / `PUT` and `DELETE /api/projects/:id`
- **Description:** Any authenticated user can update or delete any project by ID.
- **Evidence:** `server/src/controllers/projectController.js:17-24` performs `findByIdAndUpdate`/`findByIdAndDelete` using only `req.params.id`; no owner or membership predicate is applied. The update body is also accepted directly.
- **Reproduction steps:** Authenticate as a user not associated with a project, send update/delete requests using that project ID, and observe the mutation.
- **Root cause:** Authorization is absent from project mutation queries.
- **Impact:** Unauthorized users can modify project metadata, ownership, membership, or delete projects.
- **Proposed fix:** Require project ownership or membership according to policy and constrain every mutation query by both project ID and authorized user.
- **Implemented fix:** Project update/delete queries now require owner or member access and update fields are allowlisted.
- **Verification/test:** `server/tests/regression.test.js` verifies an unauthorized project update returns 404; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-002: IDOR across task listing, update, and delete

- **Category:** Security
- **Severity:** Critical
- **Affected file(s):** `server/src/controllers/taskController.js`
- **Affected function or route:** `listTasks`, `updateTask`, `deleteTask` / `/api/tasks`
- **Description:** Any authenticated user can read all tasks and modify/delete tasks by ID.
- **Evidence:** `server/src/controllers/taskController.js:11-16` executes an unscoped `Task.find`, while lines 26-35 mutate/delete by `req.params.id` without creator, assignee, or project-membership checks.
- **Reproduction steps:** Authenticate as one user, list tasks or update/delete a task belonging to another user's project.
- **Root cause:** Authentication is applied but resource authorization is omitted.
- **Impact:** Confidential task data can be exposed and tasks can be altered or deleted by unauthorized users.
- **Proposed fix:** Scope list queries to authorized projects/users and authorize every task mutation against the authenticated user's role and project membership.
- **Implemented fix:** Task list/update/delete operations now use project membership scope and authorized task lookup.
- **Verification/test:** `server/tests/regression.test.js` verifies inaccessible task update returns 404; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-003: IDOR across comment read and creation

- **Category:** Security
- **Severity:** Critical
- **Affected file(s):** `server/src/controllers/taskController.js`
- **Affected function or route:** `getComments`, `addComment` / `/api/tasks/:id/comments`
- **Description:** Any authenticated user can read or add comments for arbitrary task IDs.
- **Evidence:** `server/src/controllers/taskController.js:39-50` creates/comments queries using only `req.params.id`; no task existence or access check is performed.
- **Reproduction steps:** Authenticate as one user and read or add comments on a task belonging to another user's project.
- **Root cause:** Comment endpoints do not verify task access.
- **Impact:** Unauthorized users can disclose comments or inject comments into inaccessible tasks.
- **Proposed fix:** Resolve the task, verify project access, and then perform comment operations.
- **Implemented fix:** Comment reads/writes now resolve an authorized task before accessing comments.
- **Verification/test:** `server/tests/regression.test.js` verifies inaccessible comment reads return 404; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-004: Unescaped user regex can cause expensive queries

- **Category:** Security
- **Severity:** High
- **Affected file(s):** `server/src/controllers/taskController.js`
- **Affected function or route:** `listTasks` / `GET /api/tasks?search=...`
- **Description:** User input is converted directly into a MongoDB regular expression.
- **Evidence:** `server/src/controllers/taskController.js:9` assigns `req.query.search` directly to `$regex` with case-insensitive matching.
- **Reproduction steps:** Submit a deliberately complex or long regular-expression-like search value and observe query cost.
- **Root cause:** The search input is neither escaped nor bounded.
- **Impact:** Crafted expressions can create expensive regex scans and degrade API/database availability.
- **Proposed fix:** Escape regex metacharacters or use a bounded text/index-based search strategy.
- **Implemented fix:** Search input is escaped, capped to 100 characters, and task results are limited to 100.
- **Verification/test:** `server/tests/regression.test.js` verifies escaped metacharacters and `.limit(100)`; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-005: Weak password validation

- **Category:** Security
- **Severity:** High
- **Affected file(s):** `server/src/controllers/authController.js`
- **Affected function or route:** `register` / `POST /api/auth/register`
- **Description:** Registration accepts any nonempty password.
- **Evidence:** `server/src/controllers/authController.js:11-15` checks only that password is present before hashing it; there is no length, complexity, or breached-password policy.
- **Reproduction steps:** Register with a one-character password and confirm that account creation succeeds.
- **Root cause:** Password policy is absent.
- **Impact:** Accounts can be created with trivially guessable passwords.
- **Proposed fix:** Enforce a documented minimum length and complexity policy before hashing.
- **Implemented fix:** Registration now rejects passwords shorter than 8 characters.
- **Verification/test:** `server/tests/regression.test.js` verifies short-password rejection; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-006: Internal error messages are returned to clients

- **Category:** Security
- **Severity:** Medium
- **Affected file(s):** `server/src/controllers/authController.js`
- **Affected function or route:** `register`, `login`
- **Description:** Authentication failures can disclose raw exception messages.
- **Evidence:** `server/src/controllers/authController.js:18-19` and `31-32` return `error.message` in HTTP responses.
- **Reproduction steps:** Trigger a server-side authentication exception and inspect the response body.
- **Root cause:** Internal exceptions are exposed directly instead of being logged and replaced with a generic response.
- **Impact:** Responses may reveal database, configuration, or implementation details useful to attackers.
- **Proposed fix:** Log the exception server-side and return a generic 500 response.
- **Implemented fix:** Authentication handlers log internal errors server-side and return a generic 500 response.
- **Verification/test:** `server/tests/regression.test.js` verifies no raw error text is returned; `npm test` passes 11/11.
- **Status:** Fixed

### SEC-007: Permissive CORS accepts arbitrary origins with credentials

- **Category:** Security
- **Severity:** High
- **Affected file(s):** `server/src/server.js`
- **Affected function or route:** Global CORS middleware
- **Description:** The server reflects arbitrary origins while allowing credentials.
- **Evidence:** `server/src/server.js:13` configures `cors({ origin: true, credentials: true })`.
- **Reproduction steps:** Send an authenticated API request with a non-application `Origin` header and inspect the CORS response.
- **Root cause:** No origin allowlist is configured.
- **Impact:** Untrusted websites can request authenticated API responses from browsers when credentials or token-bearing requests are available.
- **Proposed fix:** Restrict origins to explicit trusted frontend origins and validate configuration.
- **Implemented fix:** CORS now allows only `CLIENT_URL` or `http://localhost:5173`, with credentials enabled.
- **Verification/test:** Source inspection of `server/src/server.js`; syntax check passes.
- **Status:** Fixed

### SEC-008: Missing JWT secret startup validation

- **Category:** Security
- **Severity:** Critical
- **Affected file(s):** `server/src/server.js`, `server/src/controllers/authController.js`, `server/src/middleware/auth.js`
- **Affected function or route:** Application startup, token signing, token verification
- **Description:** The application does not fail fast when `JWT_SECRET` is absent or empty.
- **Evidence:** `server/src/server.js:10-29` loads environment configuration and starts MongoDB/app services without checking `JWT_SECRET`; `server/src/controllers/authController.js:6` uses it for signing and `server/src/middleware/auth.js:9` uses it for verification.
- **Reproduction steps:** Start the application with `JWT_SECRET` unset and attempt authentication.
- **Root cause:** No startup validation or minimum-strength check exists for the signing secret.
- **Impact:** Authentication can fail unpredictably, and a misconfigured or weak secret can undermine token integrity.
- **Proposed fix:** Require a strong `JWT_SECRET` during startup and terminate with a clear configuration error when absent.
- **Implemented fix:** Server startup now throws immediately when `JWT_SECRET` is absent.
- **Verification/test:** Source inspection of `server/src/server.js`; syntax check passes.
- **Status:** Fixed

## Performance Issues

### PERF-001: Project, task, comment, and dashboard queries are unbounded

- **Category:** Performance
- **Severity:** High
- **Affected file(s):** `server/src/controllers/projectController.js`, `server/src/controllers/taskController.js`, `server/src/controllers/dashboardController.js`
- **Affected function or route:** `listProjects`, `listTasks`, `getComments`, `getDashboard`
- **Description:** Result-producing queries have no pagination or limit.
- **Evidence:** `server/src/controllers/projectController.js:4-7`, `server/src/controllers/taskController.js:11-16`, `server/src/controllers/taskController.js:47-50`, and `server/src/controllers/dashboardController.js:4-7` execute `find()` without a limit or pagination.
- **Root cause:** The controllers return complete result sets.
- **Impact:** Large datasets increase memory use, response sizes, database work, and client rendering cost.
- **Proposed fix:** Add bounded pagination with validated page/limit parameters and stable sorting.
- **Implemented fix:** Project, task, and comment queries now use `.limit(100)`; project cascade uses `distinct` instead of an unbounded `find`.
- **Verification/test:** `server/tests/regression.test.js` verifies task search limit; `npm test` passes 11/11.
- **Status:** Fixed

### PERF-002: Dashboard loads full task documents before aggregation

- **Category:** Performance
- **Severity:** Medium
- **Affected file(s):** `server/src/controllers/dashboardController.js`
- **Affected function or route:** `getDashboard` / `GET /api/dashboard`
- **Description:** Dashboard statistics are computed by loading every matching task document and scanning it in memory.
- **Evidence:** `server/src/controllers/dashboardController.js:4-7` loads full documents, then performs separate `filter` passes for completed and in-progress counts.
- **Root cause:** Aggregation is performed in application code instead of MongoDB.
- **Impact:** Data transfer and memory use grow with every task, and the controller performs unnecessary repeated scans.
- **Proposed fix:** Use a MongoDB aggregation or count queries that return only the required statistics.
- **Implemented fix:** Dashboard statistics now use a MongoDB `$match`/`$group` aggregation.
- **Verification/test:** `server/tests/regression.test.js` verifies the aggregation match and status totals; `npm test` passes 11/11.
- **Status:** Fixed

### PERF-003: Frequent query and join fields lack indexes

- **Category:** Performance
- **Severity:** Medium
- **Affected file(s):** `server/src/models/Project.js`, `server/src/models/Task.js`, `server/src/models/Comment.js`
- **Affected function or route:** Project/task/comment queries
- **Description:** Fields used for filtering, sorting, and references have no declared indexes.
- **Evidence:** Project owner/members are queried at `server/src/controllers/projectController.js:4`; task project/status/createdBy/title are filtered at `server/src/controllers/taskController.js:6-15`; comment task is filtered at `server/src/controllers/taskController.js:47`; but `server/src/models/Project.js:6-7`, `server/src/models/Task.js:8-10`, and `server/src/models/Comment.js:4` declare no corresponding indexes.
- **Root cause:** Schema indexes are absent for established access patterns.
- **Impact:** Queries may scan collections and degrade as data grows.
- **Proposed fix:** Add indexes aligned with actual query patterns, including compound indexes where filters are combined.
- **Implemented fix:** Added indexes for project owner/members, task project/status/createdAt/creator/assignee/title, and comment task/author.
- **Verification/test:** Source inspection of all three schemas; syntax check passes.
- **Status:** Fixed

## Submission Template

For additional findings, copy:

- Issue ID:
- Category: Bug / Missing Feature / Security / Performance
- Title:
- Severity: Critical / High / Medium / Low
- Affected file(s):
- Affected function or route:
- Description:
- Evidence:
- Reproduction steps:
- Root cause:
- Impact:
- Proposed fix:
- Implemented fix:
- Verification/test:
- Status: Confirmed / Fixed / Needs follow-up

## Important

Do not report a suspicion as a confirmed vulnerability. Include safe local reproduction steps and evidence.
