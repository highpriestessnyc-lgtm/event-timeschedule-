// エントリー表／名簿の写真から名前候補を読み取る（アーティファクト版 readEntryPhoto 相当）。
import { completeWithImage, handle } from "./_lib.js";

const schema = {
  type: "object",
  properties: {
    people: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          genre: { type: "string" },
          division: { type: "string" },
        },
        required: ["name", "genre", "division"],
      },
    },
  },
  required: ["people"],
};

export default handle(async ({ dataBase64, mimeType }) => {
  return completeWithImage({
    prompt:
      "この写真はダンスイベントのエントリー表／名簿です。写っている全員の名前を読み取り、一覧にしてください。ジャンルや部門（クラス）が名前のそばに書かれている場合は、それも読み取ってください。書かれていないジャンル／部門は空欄のままにし、推測で埋めないでください。判読が難しい名前も、読める範囲で候補として出してください。",
    schema,
    dataBase64,
    mimeType,
  });
});
