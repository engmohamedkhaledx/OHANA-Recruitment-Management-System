alter table public.applicants
  add column preferred_department_status text not null default 'pending'
    check (preferred_department_status in ('pending', 'accepted', 'rejected')),
  add column second_choice_department_status text not null default 'pending'
    check (second_choice_department_status in ('pending', 'accepted', 'rejected'));
