-- Allow the trusted local importer to read and insert applicants.
-- This does not bypass or alter authenticated-user RLS policies.
grant select, insert on public.applicants to service_role;
