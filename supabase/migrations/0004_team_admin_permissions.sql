-- Server-only team management needs profile and department reads,
-- plus profile upserts after Supabase Auth invitations.
grant select, insert, update on public.profiles to service_role;
grant select on public.departments to service_role;
grant insert on public.audit_logs to service_role;