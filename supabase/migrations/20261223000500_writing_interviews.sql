-- =============================================================
-- Phase 5：書類・面接対策
-- =============================================================

-- ---------- 書類（document_versions）：同じ書類の版をまとめる ----------
-- group_id が同じ行が1つの書類の版（version 1, 2, ...）。最終確定は本人の操作でのみ行う。
alter table public.document_versions
  add column group_id uuid not null default gen_random_uuid(),
  add column title text,
  add constraint document_versions_title_length check (title is null or char_length(title) <= 200),
  add constraint document_versions_content_length check (char_length(content) between 1 and 30000),
  add constraint document_versions_note_length check (change_note is null or char_length(change_note) <= 2000);

create unique index document_versions_group_version on public.document_versions (group_id, version);
-- 最終確定できる版は1つの書類につき1つだけ
create unique index document_versions_one_final on public.document_versions (group_id) where is_final;
create index document_versions_user_group on public.document_versions (user_id, group_id, version desc);
create index document_versions_application on public.document_versions (user_id, application_id);

-- 同じ書類の版は同じユーザー・同じ応募先・同じ種類であること
-- （他のユーザーの行も確認するため security definer。読み取りのみ）
create or replace function public.ensure_document_group_consistent()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.document_versions v
    where v.group_id = new.group_id and v.id <> new.id
      and (v.user_id <> new.user_id or v.doc_type <> new.doc_type
           or v.application_id is distinct from new.application_id)
  ) then
    raise exception 'document version does not match its group' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger ensure_document_group_consistent before insert or update on public.document_versions
  for each row execute function public.ensure_document_group_consistent();

-- ---------- 面接（interviews）：記録の上限 ----------
alter table public.interviews
  add constraint interviews_reflection_length check (reflection is null or char_length(reflection) <= 10000),
  add constraint interviews_location_length check (location_or_url is null or char_length(location_or_url) <= 500),
  add constraint interviews_questions_array check (jsonb_typeof(questions) = 'array'),
  add constraint interviews_answers_array check (jsonb_typeof(answers) = 'array');

create index interviews_application on public.interviews (user_id, application_id, scheduled_at);

revoke execute on function public.ensure_document_group_consistent() from public, anon, authenticated;
