# AGENTS.md — Engineering Incident & Remediation Runbook

## 1. System Context & Boundaries
- **Repository:** `taskflow-codebase-detective` (MERN: `server/src/` Express + Mongoose, `client/src/` React + Vite).
- **Evidence Log:** `docs/STUDENT_ISSUE_TEMPLATE.md` (confirmed root causes) & `docs/SUBMISSION_CHECKLIST.md` (verification gates).
- **Hygiene:** Ignore all `:Zone.Identifier` files. Never touch `.env`, secrets, or unrelated modules outside the requested slice.

## 2. Mandatory Debugging Protocol (Do Not Skip Steps)
1. **Evidence First:** Never guess or patch symptoms. Verify the exact `file:line` root cause and caller blast radius before editing code.
2. **Test-Driven Remediation (TDD):** For every bug or security flaw, write an automated regression test (`node:test`) that fails against the buggy behavior *before* applying the fix.
3. **Minimal Surgical Diffs:** Make the smallest possible change that resolves the root cause. Preserve existing API routes, response shapes, and public function signatures unless fixing a broken contract.
4. **No Silent Failures:** Never swallow errors with empty `catch` blocks, and never leak internal stack traces or `error.message` to HTTP clients.

## 3. Production Security, Data & Performance Guardrails
- **Authorization (IDOR Prevention):** Verify project ownership or membership on every project, task, and comment read/write.
- **Referential Integrity:** Validate referenced IDs (`project`, `assignedTo`, `task`) before persistence; cascade-delete child tasks when deleting a project.
- **Query Safety & Scale:** Escape user input before `$regex`; bound list queries with `.limit()`; push counts/aggregations to MongoDB (`countDocuments`/`aggregate`); index foreign-key and filter fields.
- **Fail-Fast Config:** Validate required environment variables (`JWT_SECRET`) at server startup.

## 4. Verification & Post-Fix Documentation Gates
- **Scope-Scoped Verification (Run ONLY for touched areas):**
  - If `server/` files were modified: run `node --check` on modified `.js` files and `npm test` (`node --test`) inside `server/`.
  - If `client/` files were modified: run `npm run build` inside `client/` (do NOT run `server/` tests unless `server/` changed).
- **Audit Trail:** Update `docs/STUDENT_ISSUE_TEMPLATE.md` and `docs/SUBMISSION_CHECKLIST.md` with exact fixes applied and actual test/build outputs.
- **Chat Response Format:** Output **ONLY** a 4-bullet summary (`Root cause & files changed`, `Regression tests/build & command output`, `Edge cases & blast radius checked`, `Docs updated`).
