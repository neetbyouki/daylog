// daylog-chat：ペットの会話・夜の一言・育成の3問（Claude API）を受け持っていた関数
// 2026-12-30 ペットの機能を消したので止めた。何が来ても Claude API は呼ばず、「もうない」と返すだけ（お金がかからない）
// 前の中身は git の履歴（2026-12-30 より前）にある
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
Deno.serve((req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  return new Response(JSON.stringify({ error: { code: "gone", message: "ペットの機能は消した（2026-12-30）" } }), { status: 410, headers: { ...CORS, "Content-Type": "application/json" } });
});
