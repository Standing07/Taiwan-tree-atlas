-- 樹洞留言的資料表與安全規則（首次建立用）
-- 用法：Supabase 後台 → SQL Editor → New query → 貼上整段 → Run
--
-- 這份刻意「只新增、不刪除」：沒有 drop table / delete / truncate，
-- 不會動到任何既有資料，Supabase 也不會跳出破壞性操作警告。
--
-- 設計原則：
--   1. 任何人都可以「新增」與「讀取」留言（這是公開樹洞的本質）
--   2. 沒有人可以透過前端「修改」或「刪除」別人的留言
--   3. 被檢舉滿 3 次的留言自動從公開清單隱藏，等管理者複查
--   4. 前端只拿得到 anon key，所有權限由下面的 RLS 規則決定

create table if not exists public.tree_comments (
  id           bigint generated always as identity primary key,
  tree_id      text        not null,          -- 樹的編號，或 ROAD-<城市>-<路名>
  nick         text        not null default '',
  body         text        not null,
  created_at   timestamptz not null default now(),
  report_count integer     not null default 0,
  hidden       boolean     not null default false,

  constraint body_not_blank check (length(btrim(body)) > 0),
  constraint body_max_len   check (length(body) <= 300),
  constraint nick_max_len   check (length(nick) <= 20),
  constraint tree_id_len    check (length(tree_id) between 1 and 120)
);

-- 依樹（或路）查留言時要快
create index if not exists tree_comments_tree_idx
  on public.tree_comments (tree_id, created_at desc);

-- 首頁「最近的樹洞」用
create index if not exists tree_comments_recent_idx
  on public.tree_comments (created_at desc);

alter table public.tree_comments enable row level security;

-- 讀：只讀得到沒被隱藏的留言
create policy "任何人可讀未隱藏留言"
  on public.tree_comments for select
  using (hidden = false);

-- 寫：任何人可新增，但不能自己指定 hidden / report_count（只能用預設值）
create policy "任何人可新增留言"
  on public.tree_comments for insert
  with check (hidden = false and report_count = 0);

-- 沒有 update / delete 的 policy，所以前端改不動也刪不掉別人的留言。

grant select, insert on public.tree_comments to anon;

-- 檢舉：包成函式，使用者只能「讓檢舉數加一」，不能亂改其他欄位。
create function public.report_comment(comment_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.tree_comments
     set report_count = report_count + 1,
         hidden = (report_count + 1 >= 3)
   where id = comment_id;
end;
$$;

grant execute on function public.report_comment(bigint) to anon;

-- ── 管理小抄（日後要用時，單獨在 SQL Editor 執行）─────────────
--   看最新留言：   select * from tree_comments order by created_at desc limit 50;
--   看被檢舉的：   select * from tree_comments where report_count > 0 order by report_count desc;
--   手動隱藏某則： update tree_comments set hidden = true where id = 123;
--   恢復某則：     update tree_comments set hidden = false, report_count = 0 where id = 123;
