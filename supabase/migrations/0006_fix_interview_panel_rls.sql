-- Correlate interview access to the outer interview row explicitly.
drop policy if exists "read authorized interviews" on public.interviews;
create policy "read authorized interviews" on public.interviews for select to authenticated
using (
  public.is_admin_or_hr()
  or exists (
    select 1 from public.interview_panelists p
    where p.interview_id = public.interviews.id
      and p.interviewer_id = auth.uid()
  )
);

-- Evaluations must belong to an interview assigned to the submitting panelist.
drop policy if exists "panelist submit evaluation" on public.evaluations;
create policy "panelist submit evaluation" on public.evaluations for insert to authenticated
with check (
  interviewer_id = auth.uid()
  and exists (
    select 1 from public.interview_panelists p
    where p.interview_id = public.evaluations.interview_id
      and p.interviewer_id = auth.uid()
  )
);
