-- イベント タイムスケジュール作成（Vercel版）用テーブル
-- Supabase ダッシュボード → SQL Editor に貼って実行してください。
-- 出面帳と同じ Supabase プロジェクトに作れば、同じURL/anon keyで使えます。
--
-- イベント1件 = 1行。スケジュール全体は JSON 文字列 `doc` に保存します
-- （Muse アーティファクト版と同じ形式なので、既存データをそのまま移行できます）。

create table if not exists public.event_schedules (
  id bigint generated always as identity primary key,
  name text not null default '',
  doc text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- スタッフ共有のため、anon（公開キー）から読み書きできるようにします。
-- ※ URLとanon keyを知っている人は編集できます。当日運用の共有用途向けの設定です。
alter table public.event_schedules enable row level security;

drop policy if exists "event_schedules anon select" on public.event_schedules;
drop policy if exists "event_schedules anon insert" on public.event_schedules;
drop policy if exists "event_schedules anon update" on public.event_schedules;
drop policy if exists "event_schedules anon delete" on public.event_schedules;

create policy "event_schedules anon select"
  on public.event_schedules for select to anon using (true);
create policy "event_schedules anon insert"
  on public.event_schedules for insert to anon with check (true);
create policy "event_schedules anon update"
  on public.event_schedules for update to anon using (true) with check (true);
create policy "event_schedules anon delete"
  on public.event_schedules for delete to anon using (true);
