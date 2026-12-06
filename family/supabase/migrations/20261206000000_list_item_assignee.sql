-- To-dos can be assigned to a family member ("for whom?").
alter table public.list_items
  add column if not exists assigned_to uuid references public.members (id) on delete set null;
create index if not exists list_items_assigned_idx on public.list_items (family_id, assigned_to) where done = false;
