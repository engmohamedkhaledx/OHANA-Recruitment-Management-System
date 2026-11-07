-- OHANA Recruitment Management System
-- Apply with: supabase db push OR paste into Supabase SQL Editor.
create extension if not exists pgcrypto;

create type public.app_role as enum ('super_admin','president','vice_president','hr','department_head','interviewer');
create type public.applicant_status as enum ('new','under_review','shortlisted','interview_scheduled','interview_completed','accepted','rejected','on_hold');
create type public.recommendation as enum ('strongly_recommended','recommended','maybe','not_recommended');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  role public.app_role not null default 'interviewer',
  department_id uuid,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.profiles add constraint profiles_department_fk
  foreign key (department_id) references public.departments(id) on delete set null;

create table public.applicants (
  id uuid primary key default gen_random_uuid(),
  application_id text unique,
  full_name text not null,
  email text,
  phone text,
  university_id text,
  faculty text,
  level text,
  preferred_department text,
  second_choice_department text,
  previous_experience text,
  why_join text,
  source_created_at text,
  status public.applicant_status not null default 'new',
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index applicants_status_idx on public.applicants(status);
create index applicants_department_idx on public.applicants(preferred_department);
create index applicants_name_idx on public.applicants using gin (to_tsvector('simple', coalesce(full_name,'') || ' ' || coalesce(email,'') || ' ' || coalesce(university_id,'')));

create table public.interviews (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants(id) on delete cascade,
  title text not null default 'Recruitment Interview',
  scheduled_at timestamptz not null,
  duration_minutes int not null default 20 check(duration_minutes between 5 and 240),
  location text,
  meeting_url text,
  status text not null default 'scheduled' check(status in ('scheduled','in_progress','completed','cancelled','no_show')),
  created_by uuid references public.profiles(id),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index interviews_scheduled_idx on public.interviews(scheduled_at);

create table public.interview_panelists (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  interviewer_id uuid not null references public.profiles(id) on delete cascade,
  invited_at timestamptz not null default now(),
  unique(interview_id, interviewer_id)
);

create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references public.interviews(id) on delete cascade,
  interviewer_id uuid not null references public.profiles(id) on delete cascade,
  communication int not null check(communication between 1 and 10),
  teamwork int not null check(teamwork between 1 and 10),
  problem_solving int not null check(problem_solving between 1 and 10),
  commitment int not null check(commitment between 1 and 10),
  creativity int not null check(creativity between 1 and 10),
  department_knowledge int not null check(department_knowledge between 1 and 10),
  strengths text,
  weaknesses text,
  notes text,
  recommendation public.recommendation not null,
  submitted_at timestamptz not null default now(),
  unique(interview_id, interviewer_id)
);

create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

insert into public.departments(name) values
 ('Marketing'),('Public Relations'),('Project Management'),('Operations'),
 ('Presentation'),('HR'),('Visuals Production'),('Script Writing')
on conflict(name) do nothing;

create or replace function public.current_role()
returns public.app_role language sql stable security definer set search_path=public
as $$ select role from public.profiles where id=auth.uid() and is_active=true $$;

create or replace function public.is_admin_or_hr()
returns boolean language sql stable security definer set search_path=public
as $$ select coalesce(public.current_role() in ('super_admin','president','vice_president','hr'),false) $$;

create or replace function public.can_access_applicant(target_id uuid)
returns boolean language sql stable security definer set search_path=public
as $$
 select public.is_admin_or_hr()
 or exists (
   select 1 from public.interviews i
   join public.interview_panelists p on p.interview_id=i.id
   where i.applicant_id=target_id and p.interviewer_id=auth.uid()
 )
 or exists (
   select 1 from public.applicants a join public.profiles me on me.id=auth.uid()
   where a.id=target_id and me.role='department_head'
   and (me.department_id is not null and me.department_id in
      (select d.id from public.departments d where d.name=a.preferred_department or d.name=a.second_choice_department))
 );
$$;

alter table public.profiles enable row level security;
alter table public.departments enable row level security;
alter table public.applicants enable row level security;
alter table public.interviews enable row level security;
alter table public.interview_panelists enable row level security;
alter table public.evaluations enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles read self or management" on public.profiles for select to authenticated
using (id=auth.uid() or public.current_role() in ('super_admin','president','vice_president','hr'));
create policy "management update profiles" on public.profiles for update to authenticated
using (public.current_role() in ('super_admin','president','vice_president'))
with check (public.current_role() in ('super_admin','president','vice_president'));

create policy "authenticated read departments" on public.departments for select to authenticated using(true);
create policy "management manage departments" on public.departments for all to authenticated
using (public.current_role() in ('super_admin','president','vice_president','hr'))
with check (public.current_role() in ('super_admin','president','vice_president','hr'));

create policy "read authorized applicants" on public.applicants for select to authenticated
using (public.can_access_applicant(id));
create policy "hr management applicant insert" on public.applicants for insert to authenticated
with check (public.is_admin_or_hr());
create policy "hr management applicant update" on public.applicants for update to authenticated
using (public.is_admin_or_hr()) with check (public.is_admin_or_hr());
create policy "super admin applicant delete" on public.applicants for delete to authenticated
using (public.current_role()='super_admin');

create policy "read authorized interviews" on public.interviews for select to authenticated
using (public.is_admin_or_hr() or exists(select 1 from public.interview_panelists p where p.interview_id=id and p.interviewer_id=auth.uid()));
create policy "hr create interviews" on public.interviews for insert to authenticated with check(public.is_admin_or_hr());
create policy "hr update interviews" on public.interviews for update to authenticated using(public.is_admin_or_hr()) with check(public.is_admin_or_hr());
create policy "hr delete interviews" on public.interviews for delete to authenticated using(public.current_role() in ('super_admin','hr'));

create policy "panelists see assigned panels" on public.interview_panelists for select to authenticated
using (interviewer_id=auth.uid() or public.is_admin_or_hr());
create policy "hr manage panelists" on public.interview_panelists for all to authenticated
using(public.is_admin_or_hr()) with check(public.is_admin_or_hr());

create policy "read own or management evaluations" on public.evaluations for select to authenticated
using(interviewer_id=auth.uid() or public.is_admin_or_hr());
create policy "panelist submit evaluation" on public.evaluations for insert to authenticated
with check(interviewer_id=auth.uid() and exists(select 1 from public.interview_panelists p where p.interview_id=interview_id and p.interviewer_id=auth.uid()));
create policy "panelist update own evaluation" on public.evaluations for update to authenticated
using(interviewer_id=auth.uid()) with check(interviewer_id=auth.uid());

create policy "management audit logs" on public.audit_logs for select to authenticated
using(public.current_role() in ('super_admin','president','vice_president','hr'));
create policy "authenticated audit insert" on public.audit_logs for insert to authenticated
with check(actor_id=auth.uid());

-- Automatically create a profile on invitation/signup. New users default to interviewer;
-- privileged role assignment must be performed by an authorized administrator.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.profiles(id,full_name,role)
 values(new.id,coalesce(new.raw_user_meta_data->>'full_name',split_part(new.email,'@',1)),'interviewer')
 on conflict(id) do nothing;
 return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Audit trigger for applicant status and data changes.
create or replace function public.audit_applicant_change()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
 insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
 values(auth.uid(),tg_op,'applicant',coalesce(new.id,old.id)::text,
   jsonb_build_object('old_status',case when tg_op='INSERT' then null else old.status end,
                      'new_status',case when tg_op='DELETE' then null else new.status end));
 return coalesce(new,old);
end;
$$;
create trigger applicants_audit after insert or update or delete on public.applicants
for each row execute procedure public.audit_applicant_change();
