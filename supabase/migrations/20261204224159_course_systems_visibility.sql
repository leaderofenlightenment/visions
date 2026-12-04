-- Paid learners can read lessons. The internal systems corpus belongs to the server.
-- New or uncataloged material defaults to private until explicitly published as a lesson.
alter table public.course_documents add column system_context_only boolean not null default true;

update public.course_documents set system_context_only = false where id in (
  '189776d8f627818aa5a5e8fcc038dc16',
  '189776d8f62781569ca9fb976ca106d5',
  '189776d8f62781b48013cd66e5e79529',
  '189776d8f62781d7962df8631b189391',
  '189776d8f62781e0aef4c31f429f6591',
  '189776d8f6278123bb27fb1e27a0943a',
  '189776d8f62781c1a9bafb9169768349',
  '189776d8f62781029cc1f01704ef4e9e',
  '3b9776d8f62780bab045df09cf4c5e65'
);

create policy "Only lessons are available to learners"
  on public.course_documents as restrictive for select to authenticated
  using (not system_context_only);
