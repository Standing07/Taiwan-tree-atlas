-- 樹洞留言的資料表與安全規則
-- 用法：Supabase 後台 → SQL Editor → New query → 貼上整段 → Run
--
-- 設計原則：
--   1. 任何人都可以「新增」與「讀取」留言（這是公開樹洞的本質）
--   2. 沒有人可以透過前端「修改」或「刪除」別人的留言
--   3. 被檢舉的留言自動從公開清單隱藏，等管理者處理
--   4. 前端只拿得到 anon key，所有權限由下面的 RLS 規則決定

create table if not exists public.tree_comments (
  id          bigint generated always as identity primary key,
  tree_id     text        not null,           -- 樹的編號，或 ROAD-<城市>-<路名>
  nick        text        not null default '',
  body        text        not null,
  created_at  timestamptz not null default now(),
  report_count integer    not null default 0,
  hidden      boolean     not null default false,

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
drop policy if exists "任何人可讀未隱藏留言" on public.tree_comments;
create policy "任何人可讀未隱藏留言"
  on public.tree_comments for select
  using (hidden = false);

-- 寫：任何人可新增，但不能自己指定 hidden / report_count（用預設值）
drop policy if exists "任何人可新增留言" on public.tree_comments;
create policy "任何人可新增留言"
  on public.tree_comments for insert
  with check (hidden = false and report_count = 0);

-- 不開放 update / delete：沒有對應 policy，前端就改不動也刪不掉。

-- 檢舉：用一個函式處理，讓使用者只能「加一次檢舉數」，不能亂改其他欄位。
-- 累積 3 次檢舉自動隱藏，等你人工複查。
create or replace function public.report_comment(comment_id bigint)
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

-- 管理小抄（在 SQL Editor 執行）：
--   看最新留言：      select * from tree_comments order by created_at desc limit 50;
--   看被檢舉的：      select * from tree_comments where report_count > 0 order by report_count desc;
--   手動隱藏某則：    update tree_comments set hidden = true where id = 123;
--   恢復某則：        update tree_comments set hidden = false, report_count = 0 where id = 123;
