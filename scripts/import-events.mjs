// 既存データ（Muse アーティファクト版から書き出した seed/events/*.json）を
// Supabase の event_schedules テーブルへ取り込むスクリプト。
//
// 使い方:
//   1. supabase/schema.sql を Supabase の SQL Editor で実行しておく
//   2. .env に VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY を書く
//   3. node scripts/import-events.mjs
//
// 同じ名前のイベントが既にある場合はスキップします（再実行しても重複しません）。

import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// .env を簡易パース（dotenv 不要）
try {
  const envText = await readFile(join(root, ".env"), "utf8");
  for (const line of envText.split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.+)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
} catch {
  // .env が無ければ環境変数だけを使う
}

const URL_ = process.env.VITE_SUPABASE_URL;
const KEY = process.env.VITE_SUPABASE_ANON_KEY;
if (!URL_ || !KEY) {
  console.error("VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY が未設定です");
  process.exit(1);
}

async function sb(path, options = {}) {
  const { method = "GET", body, prefer } = options;
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      Prefer: prefer || "return=representation",
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    throw new Error(`Supabase ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const existing = await sb("event_schedules?select=id,name");
const existingNames = new Set(existing.map((r) => r.name));

const dir = join(root, "seed", "events");
const files = (await readdir(dir)).filter((f) => f.endsWith(".json")).sort();
let imported = 0;
for (const file of files) {
  const doc = JSON.parse(await readFile(join(dir, file), "utf8"));
  if (existingNames.has(doc.name)) {
    console.log(`skip (already exists): ${doc.name}`);
    continue;
  }
  await sb("event_schedules", {
    method: "POST",
    body: [{ name: doc.name, doc: JSON.stringify(doc) }],
  });
  console.log(`imported: ${doc.name}`);
  imported++;
}
console.log(`done. imported=${imported} total files=${files.length}`);
