insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'ohana-applicant-files',
  'ohana-applicant-files',
  false,
  10485760,
  array['application/pdf','image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table public.applicant_attachments (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.applicants(id) on delete cascade,
  uploaded_by uuid not null references public.profiles(id),
  storage_path text not null unique,
  file_name text not null,
  content_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  created_at timestamptz not null default now()
);

create index applicant_attachments_applicant_idx on public.applicant_attachments(applicant_id, created_at desc);
alter table public.applicant_attachments enable row level security;
grant select, insert, delete on public.applicant_attachments to authenticated;

create policy "read accessible applicant attachments" on public.applicant_attachments for select to authenticated
using (public.can_access_applicant(applicant_id));
create policy "hr add applicant attachments" on public.applicant_attachments for insert to authenticated
with check (public.is_admin_or_hr() and uploaded_by = auth.uid());
create policy "hr remove applicant attachments" on public.applicant_attachments for delete to authenticated
using (public.is_admin_or_hr());

create policy "hr upload applicant files" on storage.objects for insert to authenticated
with check (
  bucket_id = 'ohana-applicant-files'
  and public.is_admin_or_hr()
  and exists (
    select 1 from public.applicants a
    where storage.objects.name like a.id::text || '/%'
      and public.can_access_applicant(a.id)
  )
);

create policy "read accessible applicant files" on storage.objects for select to authenticated
using (
  bucket_id = 'ohana-applicant-files'
  and exists (
    select 1 from public.applicant_attachments attachment
    where attachment.storage_path = storage.objects.name
      and public.can_access_applicant(attachment.applicant_id)
  )
);

create policy "hr remove applicant files" on storage.objects for delete to authenticated
using (
  bucket_id = 'ohana-applicant-files'
  and public.is_admin_or_hr()
  and exists (
    select 1 from public.applicants a
    where storage.objects.name like a.id::text || '/%'
      and public.can_access_applicant(a.id)
  )
);

notify pgrst, 'reload schema';