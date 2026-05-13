-- リリースカウントダウン用ミニサイト（skate-live-app とは別プロジェクト）
-- Supabase SQL Editor で実行してください。
-- Authentication で Anonymous sign-ins を有効にしてください。

create table if not exists public.release_page_visits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists release_page_visits_created_at_idx on public.release_page_visits (created_at desc);

alter table public.release_page_visits enable row level security;

drop policy if exists "release_visits_insert_own" on public.release_page_visits;
create policy "release_visits_insert_own"
  on public.release_page_visits for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "release_visits_select_auth" on public.release_page_visits;
create policy "release_visits_select_auth"
  on public.release_page_visits for select to authenticated using (true);

create table if not exists public.release_board_posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  author_name text not null default '匿名',
  body text not null,
  created_at timestamptz not null default now(),
  constraint release_board_posts_author_name_len check (
    char_length(trim(author_name)) >= 1 and char_length(author_name) <= 32
  ),
  constraint release_board_posts_body_len check (
    char_length(trim(body)) >= 1 and char_length(body) <= 200
  )
);

-- 既存テーブルに author_name が無い場合のみ追加
do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'release_board_posts'
      and column_name = 'author_name'
  ) then
    alter table public.release_board_posts add column author_name text;
    update public.release_board_posts set author_name = '匿名' where author_name is null;
    alter table public.release_board_posts alter column author_name set not null;
    alter table public.release_board_posts alter column author_name set default '匿名';
    alter table public.release_board_posts add constraint release_board_posts_author_name_len check (
      char_length(trim(author_name)) >= 1 and char_length(author_name) <= 32
    );
  end if;
end $$;

create index if not exists release_board_posts_created_at_idx on public.release_board_posts (created_at desc);

alter table public.release_board_posts enable row level security;

drop policy if exists "release_posts_select" on public.release_board_posts;
create policy "release_posts_select"
  on public.release_board_posts for select to authenticated using (true);

drop policy if exists "release_posts_insert_own" on public.release_board_posts;
create policy "release_posts_insert_own"
  on public.release_board_posts for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "release_posts_delete_own" on public.release_board_posts;
create policy "release_posts_delete_own"
  on public.release_board_posts for delete to authenticated
  using (auth.uid() = user_id);

create or replace function public.get_release_visit_total()
returns bigint
language sql
security definer
set search_path = public
stable
as $$
  select count(*)::bigint from public.release_page_visits;
$$;

revoke all on function public.get_release_visit_total() from public;
grant execute on function public.get_release_visit_total() to authenticated;

create or replace function public.record_release_page_visit()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  total bigint;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  insert into public.release_page_visits (user_id) values (auth.uid());
  select count(*) into total from public.release_page_visits;
  return total;
end;
$$;

revoke all on function public.record_release_page_visit() from public;
grant execute on function public.record_release_page_visit() to authenticated;

-- Realtime（既に追加済みならエラーで無視して構いません）
alter publication supabase_realtime add table public.release_board_posts;
alter publication supabase_realtime add table public.release_page_visits;
