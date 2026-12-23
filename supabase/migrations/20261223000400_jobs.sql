-- =============================================================
-- Phase 4：求人・企業管理
-- =============================================================

-- ---------- 参照先が同じユーザーのデータかを確認する ----------
-- 外部キーの検査は RLS を通らないため、他人の企業・求人・応募のIDを指定した登録を防ぐ。
-- 引数：検査する列名と参照先テーブル名の組（例：'company_id', 'companies'）
create or replace function public.ensure_same_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  i integer := 0;
  ref_id uuid;
  ref_owner uuid;
begin
  while i < tg_nargs loop
    ref_id := (to_jsonb(new) ->> tg_argv[i])::uuid;
    if ref_id is not null then
      execute format('select user_id from public.%I where id = $1', tg_argv[i + 1])
        into ref_owner using ref_id;
      if ref_owner is null or ref_owner <> new.user_id then
        raise exception 'referenced % does not belong to the user', tg_argv[i + 1]
          using errcode = '42501';
      end if;
    end if;
    i := i + 2;
  end loop;
  return new;
end;
$$;

create trigger ensure_same_owner before insert or update on public.job_postings
  for each row execute function public.ensure_same_owner('company_id', 'companies');
create trigger ensure_same_owner before insert or update on public.applications
  for each row execute function public.ensure_same_owner('company_id', 'companies', 'job_posting_id', 'job_postings');
create trigger ensure_same_owner before insert or update on public.interviews
  for each row execute function public.ensure_same_owner('application_id', 'applications');
create trigger ensure_same_owner before insert or update on public.tasks
  for each row execute function public.ensure_same_owner('application_id', 'applications');
create trigger ensure_same_owner before insert or update on public.ai_conversations
  for each row execute function public.ensure_same_owner('application_id', 'applications');
create trigger ensure_same_owner before insert or update on public.ai_messages
  for each row execute function public.ensure_same_owner('conversation_id', 'ai_conversations');
create trigger ensure_same_owner before insert or update on public.ai_analysis
  for each row execute function public.ensure_same_owner(
    'company_id', 'companies', 'job_posting_id', 'job_postings',
    'application_id', 'applications', 'conversation_id', 'ai_conversations');
create trigger ensure_same_owner before insert or update on public.document_versions
  for each row execute function public.ensure_same_owner('document_id', 'documents', 'application_id', 'applications');

-- ---------- 入力の最終防衛線 ----------
-- 画面にリンクとして表示するため http(s) のみ許可（javascript: などを防ぐ）
alter table public.companies
  add constraint companies_website_url_scheme check (website_url is null or website_url ~* '^https?://'),
  add constraint companies_name_length check (char_length(name) between 1 and 200);
alter table public.job_postings
  add constraint job_postings_url_scheme check (url is null or url ~* '^https?://'),
  add constraint job_postings_title_length check (char_length(title) between 1 and 200),
  add constraint job_postings_salary_range check (salary_min is null or salary_max is null or salary_min <= salary_max),
  add constraint job_postings_description_length check (description is null or char_length(description) <= 30000);
alter table public.applications
  add constraint applications_memo_length check (memo is null or char_length(memo) <= 10000);

-- ---------- 応募先ごとの履歴（activity_logs）の表示用 ----------
create index if not exists activity_logs_entity_lookup
  on public.activity_logs (user_id, entity_type, entity_id, created_at desc);
