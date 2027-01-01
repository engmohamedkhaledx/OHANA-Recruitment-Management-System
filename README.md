# OHANA Recruitment Management System

A Next.js + Supabase recruitment workspace for OHANA 2026/2027.

## Included
- Branded dashboard and applicant directory
- Search, status filtering and CSV export
- Applicant lifecycle status management
- Independent acceptance decisions for each department choice
- Supabase schema for profiles, departments, applicants, panel interviews, panelists, evaluations and audit logs
- Row Level Security policies and role model
- Import CSV generated from the supplied Excel workbook (**93 applicants**)
- Invitation-first authentication (no public registration)

## Important deployment status
This is a deployable application foundation, not a live hosted service. It requires a Supabase project, environment configuration, database migrations, initial administrator setup, and production verification before real recruitment data is used. Department summaries and recruitment reports use the application's existing applicant, interview, and evaluation data.

## Local setup
1. Install Node.js 20.9+.
2. Create a Supabase project.
3. Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (browser-safe)
   - `SUPABASE_SERVICE_ROLE_KEY` (server/import only; never expose with `NEXT_PUBLIC_`)
   - `OHANA_SUPER_ADMIN_SETUP_TOKEN` (server-only random token, at least 32 characters)
4. In Supabase SQL Editor, run the SQL files in `supabase/migrations` in order.
5. Generate a random setup token locally, add it as `OHANA_SUPER_ADMIN_SETUP_TOKEN` in `.env.local`, and restart the app. For example, run `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and keep the output private.
6. Install dependencies and run:
   ```bash
   npm install
   npm run dev
   ```
7. Open `/setup-admin`, enter the setup token and trusted administrator's name/email. An existing Auth user is promoted; a new user receives a Supabase invitation. Remove `OHANA_SUPER_ADMIN_SETUP_TOKEN` from the server environment after setup and restart the app. The setup endpoint also closes automatically once an active super admin exists.

## Import the supplied applications
The source workbook is represented as `data/applicants-import.csv` (93 rows). After applying the migration and setting environment variables in `.env.local`, run from the project root:
```bash
npm run import:applicants
```
The import uses `application_id` as a unique key and ignores duplicates, so re-running it does not create duplicate applications. It reports imported, duplicate-skipped, and failed rows, and exits with a non-zero status if any rows fail. Run this script only in a trusted local environment; it uses the Supabase service-role key, which bypasses RLS.

## Roles
- `super_admin`: full administrative authority
- `president`, `vice_president`: oversight and account administration
- `hr`: applicant, interview and recruitment operations
- `department_head`: department-scoped applicant visibility (based on preferred/second-choice department)
- `interviewer`: assigned panel and own evaluation access

Navigation is limited by role: super admins and presidents can access all sections; vice presidents and HR can access Overview, Applicants, Interviews, Departments, and Reports; department heads and interviewers can access Overview, Applicants, Interviews, and Departments. Presidents can view the team roster, while only super admins can invite, create, or change team accounts. Department and report totals use only records visible to the signed-in account under Supabase Row Level Security.

Each applicant's first- and second-choice departments have independent decisions (pending, accepted, or rejected). Apply migration `0007_department_decisions.sql` to add these fields. Department summaries count accepted applicants according to the decision for that department; overall applicant status remains a separate recruitment-pipeline status.

Team invitations and role assignment are handled by server-only routes that verify the caller is an active super admin. A super admin can either send an email invitation or provide an initial password when creating a new account; share any initial password with the user through a secure channel. The service-role key must remain server-side. Existing accounts' roles are not editable from the UI; update them only through an authorized administrative procedure.

## Panel interview data model
Each interview belongs to one applicant. `interview_panelists` assigns multiple interviewers to the same interview. Each panelist submits one evaluation with six 1–10 criteria, strengths, weaknesses, notes and a recommendation. Unique constraints prevent duplicate panel assignments and duplicate evaluations per interviewer/interview.

## Public website application synchronization

The OHANA CLUB public website is the sole source of new applications. Its transactional outbox sends newly submitted records to this receiver:

```text
Applicant browser
    │ submit (existing form)
    ▼
Project A: recruitment_applications ── insert trigger ──► durable sync outbox
    │                                                       │ server-side dispatch
    │                                                       ▼
    └──────────────────────────────────────────────► Tracker integration route
                                                        │ service-role insert
                                                        ▼
                                               Project B: applicants
```

The receiver is `POST /api/integrations/ohana-applicants`. It accepts only the field mapping from the public application, checks `Authorization: Bearer ...`, and inserts using `application_id` as the unique idempotency key. A repeat request does not overwrite status, interview, evaluation, or department-decision data. No tracker decisions or statuses are sent back to Project A. The route requires the server-only `OHANA_SOURCE_SYNC_SECRET` environment variable. Set it to the same random value as `OHANA_TRACKER_SYNC_SECRET` in the public website deployment; use at least 32 random characters and never use a `NEXT_PUBLIC_` name.

Apply the public website's `supabase/migrations/20261230233000_recruitment_sync_outbox.sql` to Project A after confirming its `public.recruitment_applications` table exists. The trigger queues only new inserts and does not change application-table RLS. Project B needs no new database migration: migration `0001` already defines unique `applicants.application_id`, and `0003` grants the service role the needed insert permission.

The source site's Applications admin page displays pending/failed counts and can retry up to 10 queued records per click. A target outage does not roll back the source application. Vercel route invocations and Supabase database/API quotas still apply; this implementation uses no external automation provider and is not quota-free or unlimited.

### Deployment and verification

1. Apply the public website outbox migration to Project A after confirming the existing application table.
2. Deploy this Tracker project with the existing `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, and server-only `SUPABASE_SERVICE_ROLE_KEY`, plus `OHANA_SOURCE_SYNC_SECRET`. Generate the shared secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and set the exact same value in both projects.
3. Configure the public website with `OHANA_TRACKER_SYNC_URL=https://ohana-tracker.vercel.app/api/integrations/ohana-applicants` and `OHANA_TRACKER_SYNC_SECRET` set to the same random value as `OHANA_SOURCE_SYNC_SECRET`. Redeploy both Vercel projects after environment changes.
4. On staging, test a new submission, repeat a dispatch with the same `application_id`, and verify that the second request does not replace tracker-owned fields. Make the receiver unavailable or use a wrong secret, verify the source row remains saved and retryable, then restore configuration and retry from the source admin page.
5. Test the existing Tracker roles using their current accounts; the receiver adds no authenticated-user policies and does not change Board workflows.

For rollback, redeploy the previous app versions and disable dispatch. Preserve the Project A outbox until pending/failed payloads have been reviewed or retried. Remove only the new source trigger/function/outbox after confirming it is safe; never delete applicant records to roll back this integration.

## Production launch checklist
- Configure Supabase Auth email/SMTP, redirect URLs and password policies.
- Restrict allowed origins and configure Vercel environment variables.
- Verify every RLS policy with one test account per role.
- Add server-side invite/role-management endpoints; do not expose service-role credentials.
- Complete interview scheduling, panel assignment and evaluation forms.
- Complete department and reporting modules.
- Add automated tests, error monitoring, backups and retention policy.
- Obtain approval for handling applicant personal data; restrict exports and audit access.
- Confirm legal basis, retention period and deletion process for applicant PII.

## Data note
The import CSV contains personal applicant information from the workbook supplied in this conversation. Store it privately; do not commit it to a public repository.
