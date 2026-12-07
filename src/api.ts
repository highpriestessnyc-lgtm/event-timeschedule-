// Vercel版のデータ層。Muse アーティファクト版の server actions と同じ
// インターフェース（api.listEvents / getEvent / createEvent / saveEvent /
// deleteEvent / readEntryPhoto / readShowcasePhoto / readPosterPhoto）を、
// Supabase REST（イベント保存）と Vercel Functions（写真読み取り）で実装する。
//
// イベントは Supabase の `event_schedules` テーブルに、スケジュール全体を
// JSON 文字列 `doc` として保存する（アーティファクト版と同じ形式）。
// スタッフ全員が同じ Supabase を見るので、誰が編集しても全員に同期される。

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string) || "";
const SUPABASE_ANON_KEY =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string) || "";

function ensureConfigured() {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error(
      "Supabaseが未設定です。VITE_SUPABASE_URL と VITE_SUPABASE_ANON_KEY を設定してください。",
    );
  }
}

async function sb(
  path: string,
  options: { method?: string; body?: unknown; prefer?: string } = {},
): Promise<unknown> {
  ensureConfigured();
  const { method = "GET", body, prefer } = options;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      "Content-Type": "application/json",
      Prefer: prefer || "return=representation",
    },
    body: body != null ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Supabase ${res.status}: ${text.slice(0, 300)}`);
  }
  if (res.status === 204) return null;
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

const TABLE = "event_schedules";

type EventRow = {
  id: number;
  name: string;
  doc?: string;
  updated_at: string;
};

async function photoPost<T>(path: string, args: unknown): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === "string"
        ? data.error
        : `写真の読み取りに失敗しました (${res.status})`,
    );
  }
  return data as T;
}

export const api = {
  async listEvents(_args: Record<string, never>) {
    const rows = (await sb(
      `${TABLE}?select=id,name,updated_at&order=updated_at.desc`,
    )) as EventRow[];
    return {
      events: rows.map((row) => ({
        id: row.id,
        name: row.name,
        updated_at: row.updated_at,
      })),
    };
  },

  async getEvent(args: { id: number }) {
    const rows = (await sb(
      `${TABLE}?select=id,name,doc,updated_at&id=eq.${args.id}`,
    )) as EventRow[];
    const row = rows[0];
    if (!row) {
      throw new Error("イベントが見つかりませんでした");
    }
    return {
      id: row.id,
      name: row.name,
      doc: row.doc ?? "",
      updated_at: row.updated_at,
    };
  },

  async createEvent(args: { name: string; doc: string }) {
    const rows = (await sb(TABLE, {
      method: "POST",
      body: [{ name: args.name, doc: args.doc }],
    })) as EventRow[];
    const inserted = rows[0];
    if (!inserted) {
      throw new Error("createEvent: insert returned no rows");
    }
    return { id: inserted.id };
  },

  async saveEvent(args: { id: number; name: string; doc: string }) {
    await sb(`${TABLE}?id=eq.${args.id}`, {
      method: "PATCH",
      body: {
        name: args.name,
        doc: args.doc,
        updated_at: new Date().toISOString(),
      },
    });
    return { ok: true as const };
  },

  async deleteEvent(args: { id: number }) {
    await sb(`${TABLE}?id=eq.${args.id}`, { method: "DELETE" });
    return { ok: true as const };
  },

  async readEntryPhoto(args: { dataBase64: string; mimeType: string }) {
    return photoPost<{
      people: { name: string; genre: string; division: string }[];
    }>("/api/read-entry-photo", args);
  },

  async readShowcasePhoto(args: { dataBase64: string; mimeType: string }) {
    return photoPost<{ parts: { title: string; acts: string[] }[] }>(
      "/api/read-showcase-photo",
      args,
    );
  },

  async readPosterPhoto(args: { dataBase64: string; mimeType: string }) {
    return photoPost<{
      eventName: string;
      dateText: string;
      gatherTime: string;
      startTime: string;
      endTime: string;
      rows: { start: string; end: string; title: string; note: string }[];
      showcaseParts: { title: string; startTime: string; acts: string[] }[];
      notices: string[];
    }>("/api/read-poster-photo", args);
  },
};

// アーティファクト版 api.ts との互換のための型（実行時には使わない）。
export type ApiRequest<T> = T;
export type ApiResponse<_T, _K> = unknown;
