// ショーケース出演順リストの写真から部と演目を読み取る（アーティファクト版 readShowcasePhoto 相当）。
import { completeWithImage, handle} from "./_lib.js";

const schema = {
type: "object",
properties: {
parts: {
type: "array",
items: {
type: "object",
properties: {
title: { type: "string"},
acts: { type: "array", items: { type: "string"}},
},
required: ["title", "acts"],
},
},
},
required: ["parts"],
};

export default handle(async ({ dataBase64, mimeType}) => {
return completeWithImage({
prompt:
"この写真はダンスイベントのショーケース出演順リストです。のような見出しごとに「部」を分け、各部の中で番号付きで並んでいる演目名を、書かれている順番どおりに読み取ってください。部の見出しはの中身をそのまま（例：1部、4部：チームショーケース）使ってください。演目名が改行で折り返されている場合は1つの演目名としてつなげてください。番号（①②など）は演目名に含めないでください。写っていない演目を作らないでください。部に分かれていない場合は、titleを空欄にして1つの部にまとめてください。",
schema,
dataBase64,
mimeType,
});
});
