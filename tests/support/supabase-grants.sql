-- テスト用：Supabase が既定で付与する権限に相当
grant usage on schema public, storage to authenticated, anon;
grant all on all tables in schema public to authenticated;
grant all on storage.objects to authenticated;
