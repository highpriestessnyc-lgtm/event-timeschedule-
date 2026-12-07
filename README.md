# イベント タイムスケジュール作成（Vercel + Supabase 版）

ダンスバトルイベントのタイムスケジュール作成アプリです。
Muse のアーティファクト版から移植したもので、データは **Supabase** に保存され、
スタッフ全員が同じデータをリアルタイムに共有できます（誰かが編集すれば全員に反映）。

## 構成

- フロントエンド: React + Vite（Vercel にデプロイ）
- データ保存: Supabase（Postgres）の `event_schedules` テーブル
  - イベント1件 = 1行、スケジュール全体は JSON 文字列 `doc` に保存（アーティファクト版と同形式）
- 写真読み取り: Vercel Functions（`api/`）+ Anthropic API
  - エントリー表／ショーケース出演順／当日ポスターの3種類

## セットアップ手順

### 1. Supabase にテーブルを作る

出面帳で使っている Supabase プロジェクトをそのまま使えます（URL / anon key 共用）。

1. [Supabase ダッシュボード](https://supabase.com/dashboard) → 対象プロジェクト → **SQL Editor**
2. `supabase/schema.sql` の内容を貼って **Run**

### 2. GitHub にリポジトリを作る

`event-timeschedule` という名前で空のリポジトリを作成してください
（Muse の GitHub App からはリポジトリ作成ができないため、ここだけ手作業です）。
作成後、Muse の GitHub App の対象リポジトリに `event-timeschedule` を追加してください。

### 3. Vercel に Import する

1. Vercel → **Add New → Project** → `event-timeschedule` を Import
2. Environment Variables に登録:
   - `VITE_SUPABASE_URL` … Supabase の Project URL
   - `VITE_SUPABASE_ANON_KEY` … Supabase の anon key
   - `ANTHROPIC_API_KEY` … 写真読み取り用（任意。無いと写真読み取りだけ動きません）
3. **Deploy** を押す

### 4. 既存データを取り込む

アーティファクト版のイベント（谷山中山CUP 本体／V1／V2／V3、AIM）は
`seed/events/` に書き出し済みです。デプロイ後、手元で一度だけ実行:

```bash
cp .env.example .env   # Supabase の URL / anon key を記入
npm run import-events
```

同じ名前のイベントはスキップされるので、再実行しても重複しません。

## ローカル開発

```bash
npm install
npm run dev
```

## アーティファクト版との対応

| アーティファクト版 | Vercel 版 |
|---|---|
| server actions (listEvents 等) | `src/api.ts`（Supabase REST） |
| ctx.inference（写真読み取り） | `api/read-*.js`（Anthropic API） |
| @hatch/space-sdk/client | `src/hatch-shims.ts`（必要分だけ置換） |
| app.db (SQLite) | Supabase `event_schedules` テーブル |

`src/App.tsx` と `src/model.ts` はアーティファクト版のソースをそのまま使っています。
