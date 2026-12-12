# Student Submission Checklist

- [x] Updated source code
- [x] Architecture understanding report
- [x] Bug investigation report
- [x] Missing features report
- [x] Security vulnerability report
- [x] Performance analysis report
- [x] Rectification report
- [x] Test cases and execution evidence
- [ ] AI interaction / prompt log
- [ ] Final summary and demo

Keep secrets and local `.env` files out of your submission.

## Backend Verification Evidence

- `node --check` on modified server JavaScript: passed.
- `npm test` in `server/`: passed 15 tests, 0 failures, including register -> project -> two-task controller flow, project/assignee payload fields, and non-unique Task schema indexes.
- Live UI check with a fresh member successfully created a project and two tasks; no current add-task failure reproduced.
- Regression coverage includes BUG-001 through BUG-005, project/task/comment IDOR, assignee validation, regex escaping, query limits, password policy, and sanitized auth errors.

## Frontend Verification Evidence

- `node --test` in `client/`: passed 6 tests, 0 failures.
- `npm run build` in `client/`: passed with Vite 5.4.21; 89 modules transformed.
- Frontend fixes cover session restoration/401 cleanup, project create/edit/delete, task assignment/status editing, registration/login toggle, and task comments.
- The default React JSX binding is imported alongside hooks in `client/src/App.jsx`; `node --test` passed 6 tests and `npm run build` passed with 89 modules transformed.
- Project creation selects the new project; task submission clears stale errors and displays failures beside the task form. Client tests/build pass as above.
