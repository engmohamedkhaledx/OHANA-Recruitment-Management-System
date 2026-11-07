Run migrations in order. Never put the Supabase service-role key in browser code.
RLS is the authorization boundary; UI visibility is not a security control.
Test each policy with separate accounts for super_admin, HR, department_head and interviewer before production.
