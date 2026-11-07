-- Table privileges let authenticated users reach the RLS policies;
-- the policies remain responsible for which rows and actions are allowed.
grant select, update on public.profiles to authenticated;
grant select, insert, update, delete on public.departments to authenticated;
grant select, insert, update, delete on public.applicants to authenticated;
grant select, insert, update, delete on public.interviews to authenticated;
grant select, insert, update, delete on public.interview_panelists to authenticated;
grant select, insert, update on public.evaluations to authenticated;
grant select, insert on public.audit_logs to authenticated;