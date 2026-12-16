-- Keep private reflections separate from the Presence skill and general chat.
alter table public.os_records drop constraint os_records_slot_check,
  add constraint os_records_slot_check check (slot = 'journal-relationships' or slot ~ '^(day-[0-9]{4}-[0-9]{2}-[0-9]{2}|draft-(write|thumbnail|music|habits|fitness|meal|roleplay|romance|reframe|newsletter|landing|thread))$');
