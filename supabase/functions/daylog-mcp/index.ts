// Daylog の MCP サーバー：Muse（Meta の AI）など、外の AI から Daylog を読む・足すための入口（2026-12-30）
// ・MCP（streamable HTTP・JSON で返す）。initialize / tools/list / tools/call / ping
// ・合言葉：Authorization: Bearer <合言葉>。表 push_keys の mcp_token_sha256（合言葉の SHA-256）とくらべる。合言葉そのものはどこにも置かない
// ・道具の中身はデータベースの daylog_private.mcp_tool（public.daylog_mcp・service_role だけ）。カレンダーだけここで Google につなぐ
// ・今までの記録を直す・消す道具はない。足したものには by: 'muse'
// ・カレンダーの予定だけは消せる（2027-01-02・持ち主の頼み）：Daylog に出している4つのカレンダーの予定を event_id で。繰り返しの予定はその回だけ
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const GID = Deno.env.get("GOOGLE_CLIENT_ID") || "";
const GSECRET = Deno.env.get("GOOGLE_CLIENT_SECRET") || "";
const admin = createClient(SB_URL, SERVICE, { auth: { persistSession: false } });

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const json = (b: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });
const H = 3600e3, M = 60e3;
const pad = (n: number) => String(n).padStart(2, "0");
const jst = (t: number) => new Date(t + 9 * H);
const ymd = (d: Date) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const hmd = (t: number) => { const d = jst(t); return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const logicalDate = (t: number) => ymd(jst(t - 6 * H));
const dayStart = (d: string) => Date.parse(d + "T06:00:00+09:00");

// ── 合言葉
let KEYS: Record<string, string> | null = null; let keysAt = 0;
async function keys() {
  if (KEYS && Date.now() - keysAt < 5 * M) return KEYS;
  const { data, error } = await admin.from("push_keys").select("key,value").in("key", ["mcp_token_sha256", "owner_uid"]);
  if (error) throw error;
  KEYS = Object.fromEntries((data || []).map((r: any) => [r.key, r.value])); keysAt = Date.now(); return KEYS!;
}
async function sha256(s: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
function same(a: string, b: string) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
async function authed(req: Request) {
  const h = (req.headers.get("authorization") || "").trim();
  const tok = h.replace(/^bearer\s+/i, "").trim();
  if (tok.length < 32) return false;
  const k = await keys(); if (!k.mcp_token_sha256) return false;
  return same(await sha256(tok), k.mcp_token_sha256);
}

// ── Google カレンダー（daylog・daylog-push と同じ決まり：名前で探す）
const CAL_NAMES: Record<string, string> = { app: ".｡oO", star: "★", i1lz: "𖦹", panda: "🐼" };
async function gToken(uid: string) {
  const { data } = await admin.from("google_tokens").select("refresh_token").eq("user_id", uid).maybeSingle();
  if (!data || !GID || !GSECRET) throw new Error("Googleカレンダーにつながっていない（Daylogでログインし直すと戻る）");
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: GID, client_secret: GSECRET, refresh_token: data.refresh_token, grant_type: "refresh_token" }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error("Googleの許可が切れた（Daylogでログインし直すと戻る）");
  return j.access_token as string;
}
async function gcal(tok: string, method: string, path: string, body?: unknown, q: Record<string, string> = {}) {
  const u = new URL("https://www.googleapis.com/calendar/v3" + path); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, v);
  const r = await fetch(u, { method, headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j && j.error && j.error.message) || "Googleカレンダーのエラー");
  return j;
}
async function calendars(tok: string) {
  const list = (await gcal(tok, "GET", "/users/me/calendarList", undefined, { maxResults: "250" })).items || [];
  const out: { key: string; name: string; id: string }[] = [];
  for (const [key, name] of Object.entries(CAL_NAMES)) { const it = list.find((x: any) => (x.summaryOverride || x.summary || "").trim() === name); if (it) out.push({ key, name, id: it.id }); }
  return out;
}
// 「2027-01-05T21:00」「21:00」→ 日本時間の時刻（ms）。「HH:MM」は今日（朝6時区切り）のその時刻
function parseWhen(s: string, baseDay?: string): number {
  s = String(s || "").trim();
  const hm = s.match(/^(\d{1,2}):(\d{2})$/);
  if (hm) { const d = baseDay || logicalDate(Date.now()); const h = Number(hm[1]); return Date.parse(d + "T00:00:00+09:00") + ((h < 6 ? 24 : 0) + h) * H + Number(hm[2]) * M; }
  const t = Date.parse(/([+-]\d\d:\d\d|Z)$/.test(s) ? s : s.length <= 10 ? s + "T00:00:00+09:00" : s + (s.length === 16 ? ":00" : "") + "+09:00");
  if (!Number.isFinite(t)) throw new Error("時刻の形が読めない：" + s + "（例：2027-01-05T21:00）");
  return t;
}
const iso = (t: number) => { const d = jst(t); return `${ymd(d)}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00`; };
async function calTool(uid: string, name: string, a: any) {
  const tok = await gToken(uid);
  const cals = await calendars(tok);
  if (name === "list_events") {
    const from = a.from ? (String(a.from).length <= 10 ? dayStart(a.from) : parseWhen(a.from)) : dayStart(logicalDate(Date.now()));
    let to = a.to ? (String(a.to).length <= 10 ? dayStart(a.to) + 24 * H : parseWhen(a.to)) : from + 24 * H;
    if (to - from > 31 * 24 * H) to = from + 31 * 24 * H;
    const events: any[] = [];
    for (const c of cals) {
      const j = await gcal(tok, "GET", `/calendars/${encodeURIComponent(c.id)}/events`, undefined, { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "100", timeZone: "Asia/Tokyo" });
      for (const e of j.items || []) {
        if (!e || e.status === "cancelled" || !e.start) continue;
        const allDay = !e.start.dateTime;
        events.push({ calendar: c.name, event_id: e.id, recurring: e.recurringEventId ? true : undefined, title: e.summary || "（タイトルなし）", all_day: allDay || undefined, start: allDay ? e.start.date : hmd(Date.parse(e.start.dateTime)), end: allDay ? e.end?.date : hmd(Date.parse(e.end?.dateTime || e.start.dateTime)), _t: allDay ? Date.parse(e.start.date + "T00:00:00+09:00") : Date.parse(e.start.dateTime) });
      }
    }
    events.sort((x, y) => x._t - y._t); events.forEach((e) => delete e._t);
    return { from: hmd(from), to: hmd(to), events };
  }
  if (name === "add_event") {
    const title = String(a.title || "").trim().slice(0, 200); if (!title) throw new Error("title が要る");
    const start = parseWhen(a.start, a.date);
    const end = a.end ? parseWhen(a.end, a.date) : start + (Number(a.minutes) > 0 ? Math.min(Number(a.minutes), 24 * 60) : 60) * M;
    if (end <= start) throw new Error("終わりは始まりより後にして");
    if (start < Date.now() - 24 * H) throw new Error("過ぎた日には入れない");
    const cal = cals.find((c) => c.key === "app"); if (!cal) throw new Error("カレンダー「.｡oO」が見つからない");
    const rem = a.reminder_minutes === 0 ? [] : [{ method: "popup", minutes: Number(a.reminder_minutes) > 0 ? Math.min(Number(a.reminder_minutes), 1440) : 15 }];
    const j = await gcal(tok, "POST", `/calendars/${encodeURIComponent(cal.id)}/events`, { summary: title, description: a.note ? String(a.note).slice(0, 2000) : undefined, start: { dateTime: iso(start), timeZone: "Asia/Tokyo" }, end: { dateTime: iso(end), timeZone: "Asia/Tokyo" }, reminders: { useDefault: false, overrides: rem } });
    return { ok: true, calendar: cal.name, title, start: hmd(start), end: hmd(end), reminder: rem.length ? `${rem[0].minutes}分前` : "なし", event_id: j.id };
  }
  if (name === "delete_event") {
    const id = String(a.event_id || "").trim(); if (!id) throw new Error("event_id が要る（list_events で確かめて）");
    const pick = a.calendar ? cals.filter((c) => c.name === String(a.calendar).trim() || c.key === String(a.calendar).trim()) : cals;
    if (!pick.length) throw new Error("そのカレンダーは Daylog のカレンダーではない（.｡oO・★・𖦹・🐼 のどれか）");
    for (const c of pick) {
      let e: any;
      try { e = await gcal(tok, "GET", `/calendars/${encodeURIComponent(c.id)}/events/${encodeURIComponent(id)}`); } catch (_) { continue; }
      if (!e || !e.id || e.status === "cancelled") continue;
      await gcal(tok, "DELETE", `/calendars/${encodeURIComponent(c.id)}/events/${encodeURIComponent(id)}`, undefined, { sendUpdates: "none" });
      const allDay = !e.start?.dateTime;
      return { ok: true, deleted: { calendar: c.name, title: e.summary || "（タイトルなし）", start: allDay ? e.start?.date : hmd(Date.parse(e.start.dateTime)), end: allDay ? e.end?.date : hmd(Date.parse(e.end?.dateTime || e.start.dateTime)), recurring_instance: e.recurringEventId ? true : undefined } };
    }
    throw new Error("その予定が見つからない（もう消えているか、Daylog のカレンダーの予定ではない）");
  }
  throw new Error("unknown tool");
}

// ── 道具の一覧（説明は日本語。Muse が読む）
const S = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object", properties: props, required, additionalProperties: false });
const str = (description: string) => ({ type: "string", description });
const int = (description: string, min?: number, max?: number) => ({ type: "integer", description, ...(min != null ? { minimum: min } : {}), ...(max != null ? { maximum: max } : {}) });
const TOOLS = [
  { name: "get_mood", description: "最近の気分と体調（1〜5、1がいちばんしんどい）と体調モードを、新しい日から読む。山浦の調子を聞かれたら、答える前にこれを読む", inputSchema: S({ days: int("何日分（ふつう7）", 1, 60) }), annotations: { readOnlyHint: true } },
  { name: "get_day", description: "ある日の記録をまとめて読む：日記（時刻・本文・気分・体調）、体調モード、起きた・寝た時刻、ゲーム時間、夜モードの締めなど。1日の区切りは朝6時", inputSchema: S({ date: str("YYYY-MM-DD（なければ今日）") }), annotations: { readOnlyHint: true } },
  { name: "list_entries", description: "日記の記録を何日かまとめて読む（最大31日）", inputSchema: S({ from: str("YYYY-MM-DD（なければ3日前）"), to: str("YYYY-MM-DD（なければ今日）") }), annotations: { readOnlyHint: true } },
  { name: "list_tasks", description: "タスクとサブタスクを読む。task_id・subtask_id はタスクを終える・サブタスクを足すときに使う", inputSchema: S({ status: { type: "string", enum: ["open", "held", "done", "all"], description: "open＝まだ（ふつう）、held＝保留箱、done＝終わった（最近14日）、all" } }), annotations: { readOnlyHint: true } },
  { name: "list_goals", description: "今月の目標と今週の目標を読む（Daylogのタスク画面の「目標」と同じ。週は月曜から）。done が true なら達成。自分との約束は get_night_status で読む", inputSchema: S({ include_past: { type: "boolean", description: "true なら前の目標（新しい順に最大30件）も読む" } }), annotations: { readOnlyHint: true } },
  { name: "list_memos", description: "メモ（ひとこと）を新しい順に読む", inputSchema: S({ limit: int("何件（ふつう20）", 1, 100) }), annotations: { readOnlyHint: true } },
  { name: "list_events", description: "Googleカレンダーの予定を読む（Daylogに出すカレンダー：.｡oO・★・𖦹・🐼）。from/to がなければ今日（朝6時〜次の朝6時）", inputSchema: S({ from: str("YYYY-MM-DD か YYYY-MM-DDTHH:MM（日本時間）"), to: str("YYYY-MM-DD か YYYY-MM-DDTHH:MM（日本時間）") }), annotations: { readOnlyHint: true } },
  { name: "add_entry", description: "Daylogの今日の流れに記録（日記）を1件足す。気分（mood）・体調（body）は1〜5（1がいちばんしんどい）。数字だけの記録もできる。山浦が「記録して」と言ったときに使う", inputSchema: S({ text: str("記録の本文（山浦の言葉をなるべくそのまま）"), mood: int("気分 1〜5", 1, 5), body: int("体調 1〜5", 1, 5), time: str("いつの記録か。HH:MM（今日）か YYYY-MM-DDTHH:MM。なければ今。3日前まで"), nap: { type: "boolean", description: "昼寝の記録なら true" } }), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "set_mode", description: "体調モードを決める（好調・普通・不調・休養）。不調・休養の日は、Daylogが軽いタスクを先に出す", inputSchema: S({ mode: { type: "string", enum: ["好調", "普通", "不調", "休養"] }, date: str("YYYY-MM-DD（なければ今日。2日前まで）") }, ["mode"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "add_task", description: "タスクを足す。サブタスクもまとめて足せる", inputSchema: S({ title: str("タスクの名前"), weight: { type: "string", enum: ["軽い", "ふつう", "重い"] }, deadline: str("締切 YYYY-MM-DD"), planned_date: str("やる予定の日 YYYY-MM-DD"), subtasks: { type: "array", items: { type: "string" }, description: "サブタスクの名前" } }, ["title"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "add_subtask", description: "今あるタスクにサブタスクを1つ足す。task_id がわからなければ task_title（名前の一部でもいい）", inputSchema: S({ task_id: str("list_tasks の task_id"), task_title: str("タスクの名前（task_id がないとき）"), title: str("サブタスクの名前") }, ["title"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "complete_task", description: "タスクを終わったことにする（Daylogで戻せる）", inputSchema: S({ task_id: str("list_tasks の task_id"), task_title: str("タスクの名前（task_id がないとき）") }), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "complete_subtask", description: "サブタスクを終わったことにする（Daylogで戻せる）", inputSchema: S({ task_id: str("list_tasks の task_id"), task_title: str("タスクの名前（task_id がないとき）"), subtask_id: str("list_tasks の subtask_id"), subtask_title: str("サブタスクの名前（subtask_id がないとき）") }), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "add_memo", description: "メモ（ひとこと）を足す", inputSchema: S({ text: str("メモの本文") }, ["text"]), annotations: { readOnlyHint: false, destructiveHint: false } },
  { name: "get_night_status", description: "夜の締めの状態を読む：その日を締めたか（closed）、締めの気分・体調・一言、日中の気分・体調の平均、約束（まだ／半分／ふつう）、終えたタスク、寝る時刻（設定）。山浦が「今日を終わりにする」「寝る」と言ったら、最初にこれを読む。朝（6〜12時）に昨日を締めていなければ yesterday_unclosed が true", inputSchema: S({ date: str("YYYY-MM-DD（なければ今日。昨日まで）") }), annotations: { readOnlyHint: true } },
  { name: "close_day", description: "その日を締める（Daylogの夜モードを終えたのと同じ）。気分（mood）・体調（body）は必須で1〜5（1がいちばんしんどい）、一言（text）は任意。締めた時刻が寝た時刻として残る。山浦が終わりにすると言ってから呼ぶ。もう締めてある日に呼ぶと、数字と一言だけ直す（時刻は変わらない）", inputSchema: S({ mood: int("今日の気分 1〜5", 1, 5), body: int("今日の体調 1〜5", 1, 5), text: str("今日の一言（山浦の言葉のまま。なくてもいい）"), date: str("YYYY-MM-DD（なければ今日。昨日を締めるときだけ昨日の日付）") }, ["mood", "body"]), annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true } },
  { name: "delete_event", description: "Google カレンダーの予定を1つ消す（Daylog に出している .｡oO・★・𖦹・🐼 の予定だけ）。event_id は list_events で確かめる。繰り返しの予定はその回だけ消える。山浦がはっきり「消して」と言ったときだけ使い、消す前にどの予定か（タイトルと日時）を伝える。元に戻す道具はない", inputSchema: S({ event_id: str("list_events の event_id"), calendar: str("その予定のカレンダーの名前（list_events の calendar。わかれば）") }, ["event_id"]), annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true } },
  { name: "add_event", description: "Googleカレンダー「.｡oO」に予定を足す（Daylogの今日の流れに出る）。通知はふつう15分前", inputSchema: S({ title: str("予定の名前"), start: str("始まり YYYY-MM-DDTHH:MM（日本時間）か HH:MM（今日）"), end: str("終わり（なければ minutes か1時間）"), minutes: int("長さ（分）", 1, 1440), reminder_minutes: int("何分前に通知するか（0で通知なし、ふつう15）", 0, 1440), note: str("メモ（なくてもいい）") }, ["title", "start"]), annotations: { readOnlyHint: false, destructiveHint: false } },
];
const DB_TOOLS = new Set(["get_mood", "get_day", "list_entries", "list_tasks", "list_goals", "list_memos", "add_entry", "set_mode", "add_task", "add_subtask", "complete_task", "complete_subtask", "add_memo", "get_night_status", "close_day"]);
const INSTRUCTIONS = "Daylog は山浦（持ち主ひとり）の生活記録アプリ。1日の区切りは朝6時、時刻はすべて日本時間。気分・体調は1〜5で、1がいちばんしんどい。山浦の調子・予定・タスクについて答えるときは、推測せずに道具で読んでから答える。記録やタスクは山浦に頼まれたときだけ足す。今までの記録を直す・消す道具はない（Daylogの画面でやる）。カレンダーの予定だけは delete_event で消せる：山浦がはっきり消してと言ったときだけ。list_events で該当の予定を探し、同じような予定が複数あれば「どれ？」と聞き、消す前にタイトルと日時を伝えて、消したら消したものを短く伝える。\n夜の締め（山浦が「今日を終わりにする」「寝る」などと言ったとき）：まず get_night_status を読む。closed が true ならもう締めてあると短く伝える。まだなら、気分と体調を1〜5で1つずつ短く聞く（日中の平均があれば「だいたい3くらい？」のように添えてよい）。一言は聞いてもいいが、なくていいと言われたらそれ以上聞かない。答え済みのことは聞き直さない。説教・生活改善のアドバイスはしない。約束やタスクは山浦が話したときだけ触れる。山浦が終わりにすると言ってから close_day を呼び、締めたら『おやすみ』程度で短く終える。";

async function callTool(name: string, a: any) {
  if (DB_TOOLS.has(name)) {
    const { data, error } = await admin.rpc("daylog_mcp", { p_tool: name, p_args: a || {} });
    if (error) throw new Error(error.message);
    return data;
  }
  if (name === "list_events" || name === "add_event" || name === "delete_event") { const k = await keys(); return await calTool(k.owner_uid, name, a || {}); }
  throw new Error("その道具はない：" + name);
}

async function handle(msg: any) {
  const id = msg && msg.id; const m = msg && msg.method;
  const ok = (result: unknown) => ({ jsonrpc: "2.0", id, result });
  const err = (code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });
  if (!msg || msg.jsonrpc !== "2.0" || typeof m !== "string") return err(-32600, "Invalid Request");
  if (id === undefined || id === null) return null; // 知らせ（notifications/initialized など）は返事なし
  if (m === "initialize") return ok({ protocolVersion: (msg.params && msg.params.protocolVersion) || "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "daylog", title: "Daylog", version: "1.3.0" }, instructions: INSTRUCTIONS });
  if (m === "ping") return ok({});
  if (m === "tools/list") return ok({ tools: TOOLS });
  if (m === "tools/call") {
    const name = msg.params && msg.params.name; const args = (msg.params && msg.params.arguments) || {};
    try {
      const r = await callTool(String(name), args);
      return ok({ content: [{ type: "text", text: JSON.stringify(r, null, 1) }], structuredContent: r && typeof r === "object" && !Array.isArray(r) ? r : { result: r }, isError: false });
    } catch (e) {
      return ok({ content: [{ type: "text", text: "できなかった：" + String((e as Error)?.message || e) }], isError: true });
    }
  }
  if (m === "resources/list") return ok({ resources: [] });
  if (m === "prompts/list") return ok({ prompts: [] });
  return err(-32601, "Method not found: " + m);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405, headers: { ...CORS, Allow: "POST" } });
  try {
    if (!(await authed(req))) return json({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "unauthorized" } }, 401);
    const body = await req.json().catch(() => null);
    if (body === null) return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map(handle))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202, headers: CORS });
    }
    const r = await handle(body);
    return r ? json(r) : new Response(null, { status: 202, headers: CORS });
  } catch (e) {
    console.error(e);
    return json({ jsonrpc: "2.0", id: null, error: { code: -32603, message: "internal error" } }, 500);
  }
});
