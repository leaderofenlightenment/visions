-- Monthly priorities and their weekly overrides share one encrypted record.
alter table public.os_records drop constraint os_records_slot_check,
  add constraint os_records_slot_check check (slot = 'journal-relationships' or slot ~ '^(month-[0-9]{4}-(0[1-9]|1[0-2])|day-[0-9]{4}-[0-9]{2}-[0-9]{2}|draft-(write|thumbnail|music|habits|fitness|meal|roleplay|romance|reframe|newsletter|landing|thread))$');
