// 写真読み取り（Vercel Functions）共通処理。
// アーティファクト版の ctx.inference.complete 相当を Anthropic API で実装する。
// 環境変数 ANTHROPIC_API_KEY が必要（Vercel の Environment Variables に登録）。

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";

export async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("utf8");
  return text ? JSON.parse(text) : {};
}

export function sendJson(res, status, obj) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(obj));
}

/**
 * 画像＋プロンプトを送り、schema（JSON Schema）に沿った JSON オブジェクトを返す。
 * Anthropic の tool use を「構造化出力」として使う。
 */
export async function completeWithImage({ prompt, schema, dataBase64, mimeType }) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    const err = new Error(
      "写真読み取りは未設定です。Vercelの環境変数 ANTHROPIC_API_KEY を登録してください。",
    );
    err.statusCode = 501;
    throw err;
  }
  if (mimeType !== "image/jpeg" && mimeType !== "image/png") {
    const err = new Error("写真はJPEGまたはPNG形式でアップロードしてください。");
    err.statusCode = 400;
    throw err;
  }
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 8192,
      tools: [
        {
          name: "record_result",
          description: "読み取り結果を構造化して記録する",
          input_schema: schema,
        },
      ],
      tool_choice: { type: "tool", name: "record_result" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mimeType, data: dataBase64 },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    const err = new Error(`Anthropic API ${res.status}: ${text.slice(0, 300)}`);
    err.statusCode = 502;
    throw err;
  }
  const data = await res.json();
  const toolUse = (data.content || []).find((c) => c.type === "tool_use");
  if (!toolUse) {
    const err = new Error("写真の読み取り結果を取得できませんでした");
    err.statusCode = 502;
    throw err;
  }
  return toolUse.input;
}

export function handle(handler) {
  return async (req, res) => {
    try {
      if (req.method !== "POST") {
        return sendJson(res, 405, { error: "POST only" });
      }
      const body = await readBody(req);
      const result = await handler(body);
      return sendJson(res, 200, result);
    } catch (e) {
      return sendJson(res, e.statusCode || 500, {
        error: e.message || "読み取りに失敗しました",
      });
    }
  };
}
