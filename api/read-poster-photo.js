// 当日案内ポスターの写真からイベント情報を読み取る（アーティファクト版 readPosterPhoto 相当）。
import { completeWithImage, handle} from "./_lib.js";

const schema = {
type: "object",
properties: {
eventName: { type: "string"},
dateText: { type: "string"},
gatherTime: { type: "string"},
startTime: { type: "string"},
endTime: { type: "string"},
rows: {
type: "array",
items: {
type: "object",
properties: {
start: { type: "string"},
end: { type: "string"},
title: { type: "string"},
note: { type: "string"},
},
required: ["start", "end", "title", "note"],
},
},
showcaseParts: {
type: "array",
items: {
type: "object",
properties: {
title: { type: "string"},
startTime: { type: "string"},
acts: { type: "array", items: { type: "string"}},
},
required: ["title", "startTime", "acts"],
},
},
notices: { type: "array", items: { type: "string"}},
},
required: [
"eventName",
"dateText",
"gatherTime",
"startTime",
"endTime",
"rows",
"showcaseParts",
"notices",
],
};

export default handle(async ({ dataBase64, mimeType}) => {
return completeWithImage({
prompt:
"この写真はダンスイベント当日の案内ポスターです。次の項目を、ポスターに書かれているとおりに読み取ってください。書かれていない項目は空欄にし、推測で埋めないでください。\n" +
"・eventName: ポスター上部の大きなイベント名（日本語のメイン題名）。\n" +
"・dateText: 開催日（例：12月6日（日））を書かれているとおりに。\n" +
"・gatherTime / startTime / endTime: 「集合完了」「開始」「完全退館」などの時刻を HH:MM 形式で。\n" +
"・rows: 「当日のタイムスケジュール」欄の全行を上から順に。各行は start と end（HH:MM形式の時刻範囲）、title（項目名）、note（項目名の下や横に小さく書かれた補足説明。なければ空欄）。1行も漏らさないでください。\n" +
"・showcaseParts: 「ショーケース出演順」欄をごとに分け、title はの中身そのまま（例：1部、4部：チームショーケース）、startTime は★の後に書かれた各部の開始予定時刻（HH:MM、なければ空欄）、acts は番号付き演目名を順番どおりに（番号は含めない）。演目名が改行で折り返されている場合は1つにつなげてください。\n" +
"・notices: ポスター下部の保護者・参加者向け案内（出演順の確認、衣装、集合時刻、問い合わせ先など）を、項目ごとに「見出し：本文」を1つの文字列にして並べてください。なければ空の配列にしてください。",
schema,
dataBase64,
mimeType,
});
});
