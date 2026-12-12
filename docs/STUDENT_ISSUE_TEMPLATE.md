# TaskFlow Investigation Issue Register

## Architecture Overview

- The React/Vite frontend in `client/src/App.jsx` calls the Express API through `client/src/api.js`.
- The Express/Mongoose backend in `server/src/server.js` mounts auth, project, task, and dashboard routes under `/api`.
- Protected routes verify bearer JWTs in `server/src/middleware/auth.js`.

## Functional Bugs

### BUG-001: Task creation can create dangling project references

- **Category:** Bug
- **Severity:** High
- **Affected files:** `server/src/controllers/taskController.js:56-81` — `createTask` / `POST /api/tasks`
- **Description:** Tasks could be created with any syntactically valid project ID without verifying project existence or access.
- **Root cause:** Task creation lacked an authorized project lookup before persistence.
- **Implemented fix:** `createTask` now validates the project ID and verifies owner/member access before creating the task.
- **Status:** Fixed

### BUG-002: Comment creation can create dangling task references

- **Category:** Bug
- **Severity:** High
- **Affected files:** `server/src/controllers/taskController.js:135-142` — `addComment` / `POST /api/tasks/:id/comments`
- **Description:** Comments could be created for nonexistent or inaccessible task IDs.
- **Root cause:** Comment creation validated the body but not task existence or project access.
- **Implemented fix:** `addComment` now resolves an authorized task before creating the comment.
- **Status:** Fixed

### BUG-003: Deleting a project leaves orphaned tasks

- **Category:** Bug
- **Severity:** High
- **Affected files:** `server/src/controllers/projectController.js:43-53` — `deleteProject` / `DELETE /api/projects/:id`
- **Description:** Project deletion removed only the project document, leaving dependent tasks and comments.
- **Root cause:** The delete operation did not enforce referential cleanup.
- **Implemented fix:** Authorized project deletion now deletes dependent task IDs, their comments, and all tasks belonging to the project.
- **Status:** Fixed

### BUG-004: Dashboard excludes assigned tasks

- **Category:** Bug
- **Severity:** Medium
- **Affected files:** `server/src/controllers/dashboardController.js:3-45` — `getDashboard` / `GET /api/dashboard`
- **Description:** Dashboard totals included only tasks created by the authenticated user.
- **Root cause:** Dashboard scope matched `createdBy` only instead of both creator and assignee.
- **Implemented fix:** `getDashboard` now matches tasks where the user is the creator or assignee.
- **Status:** Fixed

### BUG-005: Dashboard counts in-progress tasks as pending

- **Category:** Bug
- **Severity:** Medium
- **Affected files:** `server/src/controllers/dashboardController.js:3-45` — `getDashboard` / `GET /api/dashboard`
- **Description:** The pending statistic was calculated from all non-completed tasks, overlapping the in-progress statistic.
- **Root cause:** Pending and in-progress statuses were conflated.
- **Implemented fix:** Dashboard aggregation counts pending only for `status === "todo"` and calculates completion from completed tasks.
- **Status:** Fixed

### BUG-006: Authentication session is lost on reload

- **Category:** Bug
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:312-340` — `App` / `/`; `client/src/api.js:59-82` — `restoreSession`
- **Description:** The stored token survived reload, but React application user state was initialized as unauthenticated.
- **Root cause:** Persisted authentication was not coupled to application session restoration.
- **Implemented fix:** `App` restores and validates stored sessions through `restoreSession`; expired or 401-invalid sessions are cleared, while unavailable network validation preserves the stored session. The JSX runtime import is also provided in `client/src/App.jsx:1-3`.
- **Status:** Fixed

### BUG-007: Task creation can submit with an empty project selection

- **Category:** Bug
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:56-105, 225-245` — `Dashboard.addTask` and task form
- **Description:** The task form could submit or appear actionable without a project selection.
- **Root cause:** UI state and submission did not consistently enforce a selected project.
- **Implemented fix:** The project select requires a value, submission is disabled until title and project are present, and missing selection produces a clear validation message.
- **Status:** Fixed

### BUG-008: Task creation fails after project creation or the first task

- **Category:** Bug
- **Severity:** High
- **Affected files:** `server/src/models/Task.js:3-18` — `Task` schema/indexes; `server/src/server.js:37-44` — startup; `server/src/controllers/taskController.js:56-81` — `createTask`; `client/src/App.jsx:56-105,225-245` — `Dashboard.addTask/addProject`
- **Description:** Stale unique indexes could reject repeated tasks, and newly created projects were not immediately selected for task creation.
- **Root cause:** Runtime database indexes could outlive the non-unique Task schema, while project creation did not update selected project state and task failures were not local to the form.
- **Implemented fix:** Server startup synchronizes Task indexes, Task payload validation and project access remain enforced, project creation selects the returned project, mutation errors are cleared, and task creation errors appear beside the task form.
- **Status:** Fixed

## Missing Features

### MF-001: No registration UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:10-54` — `Auth` / login and registration modes
- **Description:** The backend registration route existed but the frontend exposed only login.
- **Root cause:** The authentication component had no registration mode or register payload flow.
- **Implemented fix:** Added login/register toggles and registration submission to `POST /auth/register`.
- **Status:** Fixed

### MF-002: No project CRUD UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:121-173,278-305` — `Dashboard.addProject/saveProject/removeProject/beginProjectEdit` and Projects section
- **Description:** Projects were visible but could not be created, edited, or deleted through the frontend.
- **Root cause:** The dashboard rendered project rows without project mutation handlers.
- **Implemented fix:** Added create, edit, delete, cancel, confirmation, and API error handling flows.
- **Status:** Fixed

### MF-003: No task assignment or reassignment UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:56-105,251-270` — task creation/edit state and task editor
- **Description:** The frontend showed assignees but did not expose assignment controls.
- **Root cause:** Task creation and editing omitted the assignee field.
- **Implemented fix:** Added optional assignee user-ID input for creation and reassignment/unassignment for editing.
- **Status:** Fixed

### MF-004: No general task editing UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:107-119,251-270` — `beginTaskEdit/updateTask` and task editor
- **Description:** Tasks could not be edited beyond the missing status workflow.
- **Root cause:** The task UI had no status or assignee edit state and did not send task updates.
- **Implemented fix:** Added task status editing for `todo`, `in-progress`, and `done`, plus assignee editing and `PUT /api/tasks/:id` submission.
- **Status:** Fixed

### MF-005: No comment UI

- **Category:** Missing Feature
- **Severity:** Medium
- **Affected files:** `client/src/App.jsx:178-210,251-278` — comment load/add handlers and Comments section
- **Description:** Users could not view or add task comments from the frontend.
- **Root cause:** Comment API calls and per-task comment state were not integrated.
- **Implemented fix:** Added per-task comment loading/display and comment submission through `/api/tasks/:id/comments`.
- **Status:** Fixed

## Security Issues

### SEC-001: IDOR across project update and delete

- **Category:** Security
- **Severity:** Critical
- **Affected files:** `server/src/controllers/projectController.js:24-53` — `updateProject`, `deleteProject` / `PUT` and `DELETE /api/projects/:id`
- **Description:** Project mutation queries initially relied only on the supplied project ID.
- **Root cause:** Authorization was absent from project update/delete queries.
- **Implemented fix:** Mutations now require owner or member access and project update fields are allowlisted.
- **Status:** Fixed

### SEC-002: IDOR across task listing, update, and delete

- **Category:** Security
- **Severity:** Critical
- **Affected files:** `server/src/controllers/taskController.js:32-53,84-131` — `listTasks`, `updateTask`, `deleteTask` / `/api/tasks`
- **Description:** Unauthenticated resource scoping could expose or mutate tasks across projects.
- **Root cause:** Authentication was present but resource authorization was omitted.
- **Implemented fix:** Task list and mutations now scope accessible projects and resolve authorized tasks before access or deletion.
- **Status:** Fixed

### SEC-003: IDOR across comment read and creation

- **Category:** Security
- **Severity:** Critical
- **Affected files:** `server/src/controllers/taskController.js:135-152` — `getComments`, `addComment` / `/api/tasks/:id/comments`
- **Description:** Comment reads and writes could target arbitrary task IDs.
- **Root cause:** Comment endpoints did not verify task access.
- **Implemented fix:** Comment reads and writes now resolve an authorized accessible task first.
- **Status:** Fixed

### SEC-004: Unescaped user regex can cause expensive queries

- **Category:** Security
- **Severity:** High
- **Affected files:** `server/src/controllers/taskController.js:32-53` — `listTasks` / `GET /api/tasks?search=...`
- **Description:** User search input was converted directly into a MongoDB regular expression.
- **Root cause:** Search input was neither escaped nor bounded.
- **Implemented fix:** Regex metacharacters are escaped and task search input/results are capped.
- **Status:** Fixed

### SEC-005: Weak password validation

- **Category:** Security
- **Severity:** High
- **Affected files:** `server/src/controllers/authController.js:9-23` — `register` / `POST /api/auth/register`
- **Description:** Registration accepted passwords shorter than 8 characters.
- **Root cause:** Password policy was absent.
- **Implemented fix:** Registration now rejects passwords shorter than 8 characters.
- **Status:** Fixed

### SEC-006: Internal error messages are returned to clients

- **Category:** Security
- **Severity:** Medium
- **Affected files:** `server/src/controllers/authController.js:9-45` — `register`, `login`
- **Description:** Authentication handlers could disclose raw exception messages.
- **Root cause:** Internal exceptions were returned directly instead of being logged and replaced with generic responses.
- **Implemented fix:** Authentication handlers log internal errors and return a generic 500 response.
- **Status:** Fixed

### SEC-007: Permissive CORS accepts arbitrary origins with credentials

- **Category:** Security
- **Severity:** High
- **Affected files:** `server/src/server.js:19-22` — global CORS middleware
- **Description:** CORS behavior could allow arbitrary browser origins with credentials.
- **Root cause:** No trusted origin allowlist was configured.
- **Implemented fix:** CORS now allows `CLIENT_URL` or `http://localhost:5173` and requires credentials explicitly.
- **Status:** Fixed

### SEC-008: Missing JWT secret startup validation

- **Category:** Security
- **Severity:** Critical
- **Affected files:** `server/src/server.js:10-16` — startup; `server/src/controllers/authController.js:1-7,9-45` — token signing; `server/src/middleware/auth.js:5-19` — verification
- **Description:** The application could start without a JWT signing secret.
- **Root cause:** Startup did not validate required authentication configuration.
- **Implemented fix:** Server startup now throws immediately when `JWT_SECRET` is absent.
- **Status:** Fixed

## Performance Issues

### PERF-001: Project, task, comment, and dashboard queries are unbounded

- **Category:** Performance
- **Severity:** High
- **Affected files:** `server/src/controllers/projectController.js:9-14`, `server/src/controllers/taskController.js:32-53,144-152`, `server/src/controllers/dashboardController.js:3-45`
- **Description:** Result-producing queries could return complete datasets and dashboard work could be unbounded.
- **Root cause:** Controllers lacked consistent result bounds.
- **Implemented fix:** Project, task, and comment queries now use 100-result limits; project cascade uses task IDs instead of an unbounded full-document query.
- **Status:** Fixed

### PERF-002: Dashboard loads full task documents before aggregation

- **Category:** Performance
- **Severity:** Medium
- **Affected files:** `server/src/controllers/dashboardController.js:3-45` — `getDashboard` / `GET /api/dashboard`
- **Description:** Dashboard statistics were computed from full task documents and repeated application-side scans.
- **Root cause:** Statistics were not delegated to MongoDB aggregation.
- **Implemented fix:** Dashboard statistics now use a MongoDB `$match`/`$group` aggregation.
- **Status:** Fixed

### PERF-003: Frequent query and join fields lack indexes

- **Category:** Performance
- **Severity:** Medium
- **Affected files:** `server/src/models/Project.js:10-11`, `server/src/models/Task.js:14-18`, `server/src/models/Comment.js:9-10`
- **Description:** Frequently filtered project, task, and comment fields lacked aligned schema indexes.
- **Root cause:** Schema indexes did not match established access patterns.
- **Implemented fix:** Added project owner/member indexes, task project/status/createdAt/creator/assignee/title indexes, and comment task/author indexes.
- **Status:** Fixed
