// agent-101 自定义角色：存档 / LLM 生成 / 链路注入
// 设计（主人 2026-12-09 拍板）：教学大纲共享（agent101-syllabus.json），自定义角色按课
// 预生成整套消息（点一下发一条的手感与内置角色一致），检验题用大纲固定题保证判分稳定；
// 进度共享（学过 = 学过，已学课对自定义角色是复习模式）。
import type { Item, Runtime, Work } from "./schema";
import syllabusJson from "./agent101-syllabus.json";

export interface CustomChar {
  id: string;
  name: string;
  persona: string;
  llm: { baseURL: string; apiKey: string; model: string };
  createdAt: number;
}

export interface GeneratedLesson {
  opening: string[];
  question: string;
  feedback: string[];
  wrap: string[];
  /** 生成代次：复习课每次重新生成，链路 id 按代次编号 */
  n?: number;
}

export interface LessonSpec {
  id: string;
  ch: number;
  title: string;
  src: string;
  facts: string[];
  quiz: { q: string; options: string[]; correct: number; explain: string[] } | null;
  firstGate: string;
  endGate: string;
  catalogId: string;
}

export const SYLLABUS = syllabusJson as {
  version: number;
  order: string[];
  lessons: LessonSpec[];
};
export const LESSONS: Record<string, LessonSpec> = Object.fromEntries(
  SYLLABUS.lessons.map((l) => [l.id, l]),
);

// ---------- 自定义角色存档（localStorage） ----------
const CHARS_KEY = "agent101.customChars";
const GEN_PREFIX = "agent101.gen.";

export function loadChars(): CustomChar[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CHARS_KEY) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
export function saveChars(list: CustomChar[]) {
  localStorage.setItem(CHARS_KEY, JSON.stringify(list));
}
export function charByName(name: string): CustomChar | undefined {
  return loadChars().find((c) => c.name === name);
}

export function loadGens(charId: string): Record<string, GeneratedLesson> {
  try {
    const raw = JSON.parse(localStorage.getItem(GEN_PREFIX + charId) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}
export function saveGen(charId: string, lessonId: string, gen: GeneratedLesson) {
  const all = loadGens(charId);
  all[lessonId] = gen;
  localStorage.setItem(GEN_PREFIX + charId, JSON.stringify(all));
}

// ---------- 进度（共享：任何角色学完都算学过） ----------
export function customEndGate(charId: string, lessonId: string): string | null {
  const gen = loadGens(charId)[lessonId];
  if (!gen) return null;
  const n = gen.n ?? 0;
  const seqLen = gen.opening.length + (gen.question ? 1 : 0) + gen.wrap.length;
  return `cg-${charId}-${lessonId}${genSuffix(n)}-${seqLen - 1}`;
}
export function lessonLearned(lessonId: string, completed: string[]): boolean {
  const spec = LESSONS[lessonId];
  if (!spec) return false;
  if (completed.includes(spec.endGate)) return true;
  for (const c of loadChars()) {
    const eg = customEndGate(c.id, lessonId);
    if (eg && completed.includes(eg)) return true;
  }
  return false;
}
export function firstUnfinishedLesson(completed: string[]): string | null {
  for (const lid of SYLLABUS.order) if (!lessonLearned(lid, completed)) return lid;
  return null;
}

// ---------- LLM 生成（OpenAI 兼容 /chat/completions） ----------
const TEACHING_RULES = [
  "你在一个模拟微信里给一位学员讲课。严格遵守：",
  "1. 只输出一个 JSON 对象，不要输出任何其他文字或代码围栏。",
  "2. 严格按给定的知识点讲课：事实、数字、术语必须与素材一致；但表达必须用你自己的风格重新组织，禁止照搬素材原句（专有名词和数字除外）。",
  "3. 每条消息不超过 90 字，口语化、有对话感，完全符合给定的人设与说话风格（口头禅、称呼学员的方式、比喻的领域都照人设来）。",
  "4. 检验题的选项不许改动；题干可以用你的口吻重新措辞，但意思必须一致。",
  "5. 每个选项的点评 answer[i] 必须针对选项 i 的是非给出解释。",
  '输出格式：{"opening":["消息1","消息2",...],"question":"题干","answer":["选项0点评","选项1点评","选项2点评"],"wrap":["收尾1","收尾2"]}',
].join("\n");

function userPrompt(char: CustomChar, spec: LessonSpec, review: boolean): string {
  const facts = spec.facts.map((f) => "- " + f).join("\n");
  const quiz = spec.quiz;
  const quizBlock = quiz
    ? "检验题（题干可按人设口吻改写、选项一字不改）：\n题干：" +
      quiz.q +
      "\n选项：\n" +
      quiz.options.map((o, i) => `${i}. ${o}`).join("\n") +
      "\n参考点评：\n" +
      quiz.explain.map((e, i) => `${i}. ${e}`).join("\n")
    : "本课没有检验题：question 输出空字符串，answer 输出空数组 []。";
  const mode = review
    ? "这是复习课：学员已经学过本课。opening 只写 2~3 条，用快问快答/要点回顾帮他唤起记忆；wrap 只写 1 条。"
    : "这是新课：opening 4~8 条把知识点讲透（先场景钩子再讲解），wrap 1~2 条做总结并布置一个小练习。";
  return [
    `你的角色人设（学员自定义，必须严格扮演）：${char.name}\n${char.persona || "（未写人设，做一个热情、清楚的老师）"}`,
    `本节课：${spec.title}（出处 ${spec.src}）`,
    `知识点素材（事实必须与此一致）：\n${facts}`,
    quizBlock,
    mode,
  ].join("\n\n");
}

function parseGen(raw: string, hasQuiz: boolean): GeneratedLesson {
  let text = raw.trim();
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) text = fence[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start >= 0 && end > start) text = text.slice(start, end + 1);
  const obj = JSON.parse(text) as Record<string, unknown>;
  const strArr = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => String(x)).filter(Boolean) : [];
  const opening = strArr(obj.opening);
  const wrap = strArr(obj.wrap);
  const feedback = strArr(obj.answer);
  if (!opening.length) throw Error("生成结果缺少 opening");
  if (hasQuiz) {
    if (!obj.question) throw Error("生成结果缺少 question");
    if (feedback.length !== 3) throw Error("生成结果 answer 必须是 3 条点评");
  }
  return { opening, question: String(obj.question || ""), feedback, wrap };
}

export async function generateLesson(
  char: CustomChar,
  spec: LessonSpec,
  review: boolean,
): Promise<GeneratedLesson> {
  const hasQuiz = Boolean(spec.quiz);
  const ask = async (retryNote?: string): Promise<string> => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 90000);
    try {
      const url = char.llm.baseURL.replace(/\/+$/, "") + "/chat/completions";
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + char.llm.apiKey,
        },
        signal: ctrl.signal,
        body: JSON.stringify({
          model: char.llm.model,
          temperature: 0.8,
          messages: [
            { role: "system", content: TEACHING_RULES },
            {
              role: "user",
              content:
                userPrompt(char, spec, review) +
                (retryNote ? "\n\n注意：" + retryNote : ""),
            },
          ],
        }),
      });
      if (!res.ok)
        throw Error(
          "接口返回 " + res.status + "：" + (await res.text()).slice(0, 120),
        );
      const data = (await res.json()) as {
        choices?: { message?: { content?: string } }[];
      };
      return data.choices?.[0]?.message?.content ?? "";
    } finally {
      window.clearTimeout(timer);
    }
  };
  let raw = await ask();
  let gen: GeneratedLesson;
  try {
    gen = parseGen(raw, hasQuiz);
  } catch {
    raw = await ask("你上一次的输出不是合法 JSON。只输出一个 JSON 对象，不要代码围栏。");
    gen = parseGen(raw, hasQuiz);
  }
  return gen;
}

// ---------- 链路注入（运行时改内存里的 work，不动 story.json） ----------
// 第 0 代（无 n 字段的旧生成）不加后缀，兼容旧存档里已记录的节点 id
const genSuffix = (n: number) => (n > 0 ? "-g" + n : "");
const charEvent = (charId: string, lessonId: string, n: number) => `ev-${charId}-${lessonId}${genSuffix(n)}`;
const charMsg = (charId: string, lessonId: string, n: number, k: number) => `cm-${charId}-${lessonId}${genSuffix(n)}-${k}`;
const charGate = (charId: string, lessonId: string, n: number, k: number) => `cg-${charId}-${lessonId}${genSuffix(n)}-${k}`;

export function hasChain(work: Work, charId: string, lessonId: string, n: number): boolean {
  return work.nodes.some((nd) => nd.id === charEvent(charId, lessonId, n));
}

function baseNode(extra: { id: string; label: string; type: string } & Partial<Work["nodes"][number]>): Work["nodes"][number] {
  return {
    event: "",
    target: "",
    conditions: [],
    logic: "and",
    actions: [],
    next: [],
    once: false,
    x: 0,
    y: 0,
    ...extra,
  } as Work["nodes"][number];
}

function msgItem(char: CustomChar, id: string, body: string, time: string): Item {
  return {
    id,
    title: char.name,
    body,
    richText: "",
    meta: { conversationId: "chat-custom-" + char.id, participants: "owner," + char.id },
    time,
    sender: char.name,
    avatar: "",
    kind: "text",
    media: "",
    hidden: true,
    unlock: "",
    password: "",
    folder: "",
    favorite: false,
    outgoing: false,
    read: false,
    likes: 0,
    comments: [],
    timeline: "reality",
  };
}

function nowTimes(n: number): string[] {
  const out: string[] = [];
  const d = Date.now();
  for (let i = 0; i < n; i++) {
    const t = new Date(d + i * 60000);
    out.push(
      `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")} ` +
        `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`,
    );
  }
  return out;
}

export function injectLesson(
  work: Work,
  char: CustomChar,
  lessonId: string,
  gen: GeneratedLesson,
  spec: LessonSpec,
) {
  const genN = gen.n ?? 0;
  if (hasChain(work, char.id, lessonId, genN)) return;
  const seq: { body: string; kind: "msg" | "quiz" | "fb" }[] = [
    ...gen.opening.map((b) => ({ body: b, kind: "msg" as const })),
    ...(gen.question ? [{ body: gen.question, kind: "quiz" as const }] : []),
    ...(gen.question && gen.feedback.length === 3 && spec.quiz
      ? gen.feedback.map((b) => ({ body: b, kind: "fb" as const }))
      : []),
    ...gen.wrap.map((b) => ({ body: b, kind: "msg" as const })),
  ];
  const times = nowTimes(seq.length);
  const newItems: Item[] = [];
  const newNodes: Work["nodes"] = [];
  const gateIds: string[] = [];
  const fbKeys: string[] = [];
  let quizGateId = "";
  seq.forEach((s, k) => {
    const mid = charMsg(char.id, lessonId, genN, k);
    newItems.push(msgItem(char, mid, s.body, times[k]));
    if (s.kind === "fb") {
      fbKeys.push(mid);
      return;
    }
    const gid = charGate(char.id, lessonId, genN, gateIds.length);
    newNodes.push(
      baseNode({
        id: gid,
        label: "揭示 " + mid,
        type: "delay",
        delayMs: 300,
        gate: true,
        actions: [{ type: "unlock", key: mid, value: true }],
      }),
    );
    gateIds.push(gid);
    if (s.kind === "quiz") quizGateId = gid;
  });
  // 链：事件根 → 开场+题干门控 →（有题）choice → 选项门控 → 收尾门控
  const quizIdx = quizGateId ? gateIds.indexOf(quizGateId) : -1;
  const hasQuiz = spec.quiz && quizGateId !== "";
  const before = hasQuiz ? gateIds.slice(0, quizIdx + 1) : gateIds;
  const after = hasQuiz ? gateIds.slice(quizIdx + 1) : [];
  newNodes.push(
    baseNode({
      id: charEvent(char.id, lessonId, genN),
      label: "备课 " + spec.title,
      type: "event",
      event: "charlesson",
      target: char.id + ":" + lessonId + ":" + genN,
      next: before.length ? [before[0]] : [],
    }),
  );
  before.forEach((gid, i) => {
    const n = newNodes.find((x) => x.id === gid)!;
    n.next = [
      before[i + 1] ?? (hasQuiz ? "cq-" + char.id + "-" + lessonId + "-g" + genN : after[0] ?? ""),
    ].filter(Boolean);
  });
  after.forEach((gid, i) => {
    const n = newNodes.find((x) => x.id === gid)!;
    n.next = after[i + 1] ? [after[i + 1]] : [];
  });
  if (hasQuiz) {
    const optGateIds = [0, 1, 2].map((i) => `co-${char.id}-${lessonId}${genSuffix(genN)}-${i}`);
    newNodes.push(
      baseNode({
        id: "cq-" + char.id + "-" + lessonId + genSuffix(genN),
        label: "考题 · " + spec.title,
        type: "choice",
        next: optGateIds,
      }),
    );
    for (let i = 0; i < 3; i++) {
      newNodes.push(
        baseNode({
          id: optGateIds[i],
          label: spec.quiz!.options[i],
          type: "delay",
          delayMs: 300,
          gate: true,
          actions: [{ type: "unlock", key: fbKeys[i], value: true }],
          next: after[0] ? [after[0]] : [],
        }),
      );
    }
  }
  work.data.wechat = [...(work.data.wechat ?? []), ...newItems];
  work.nodes = [...work.nodes, ...newNodes];
}

// 启动时把所有已生成的课注入 work（幂等）
export function injectAllGenerated(work: Work) {
  for (const char of loadChars()) {
    const gens = loadGens(char.id);
    for (const lessonId of Object.keys(gens)) {
      const spec = LESSONS[lessonId];
      if (!spec) continue;
      injectLesson(work, char, lessonId, gens[lessonId], spec);
    }
  }
}

// ---------- 工具 ----------
export function fileToAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("无法处理图片"));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = () => reject(new Error("图片解析失败"));
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function removeGens(charId: string) {
  localStorage.removeItem(GEN_PREFIX + charId);
}

// ---------- 链路挂起/恢复（引擎只有一个 awaiting 槽） ----------
// 尼克链路的待续门控存进 runtime 变量；自定义链路开讲前挂起，回到尼克时恢复。
const PARK_KEY = "agent101.parkedNick";
const isNickNode = (id: string) => id.startsWith("u-") || /^q[12]/.test(id);

export function parkNick(s: Runtime): Runtime {
  const pending = s.awaiting || (s.scheduled || []).some((t) => isNickNode(t.nodeId));
  if (!pending) return s;
  const out = { ...s, scheduled: [...(s.scheduled || [])] };
  out.variables = {
    ...s.variables,
    [PARK_KEY]: JSON.stringify({
      awaiting: s.awaiting ?? null,
      scheduled: (s.scheduled || []).filter((t) => isNickNode(t.nodeId)),
    }),
  };
  out.awaiting = undefined;
  out.scheduled = out.scheduled.filter((t) => !isNickNode(t.nodeId));
  return out;
}

export function hasParkedNick(s: Runtime): boolean {
  return Boolean(s.variables?.[PARK_KEY]);
}

export function resumeNick(s: Runtime): Runtime {
  const raw = s.variables?.[PARK_KEY];
  if (!raw) return s;
  try {
    const p = JSON.parse(String(raw)) as {
      awaiting: string | null;
      scheduled: { nodeId: string; due: number }[];
    };
    const out = { ...s, variables: { ...s.variables } };
    delete out.variables[PARK_KEY];
    out.awaiting = p.awaiting ?? undefined;
    out.scheduled = p.scheduled;
    return out;
  } catch {
    return s;
  }
}

// ---------- 自由提问（打字问角色；与课程门控互不影响，存 localStorage） ----------
export interface ChatMsg {
  who: "me" | "char";
  body: string;
  time: string;
}
const CHAT_PREFIX = "agent101.chat.";

export function loadChat(charId: string): ChatMsg[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CHAT_PREFIX + charId) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}
export function appendChat(charId: string, msg: ChatMsg): number {
  const all = loadChat(charId);
  all.push(msg);
  localStorage.setItem(CHAT_PREFIX + charId, JSON.stringify(all));
  return all.length - 1;
}
export function nowTime(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
}

// 自由问答：带角色人设 + 课程上下文摘要 + 最近对话
export async function chatReply(
  char: CustomChar,
  history: ChatMsg[],
  courseSummary: string,
): Promise<string> {
  const recent = history
    .slice(-20)
    .map((m) => (m.who === "me" ? "学员：" : char.name + "：") + m.body)
    .join("\n");
  const sys = [
    "你在一个模拟微信里扮演学员自定义的角色，和学员自由聊天。",
    "学员正在上《深入理解 AI Agent》的课程，你可以回答课程相关的问题、用你自己的方式解释知识点，也可以正常闲聊。",
    "严格保持角色人设与说话风格。回复口语化、不超过 150 字。",
    "涉及课程事实时，以下是大纲（事实以此为准）：",
    courseSummary,
  ].join("\n");
  const user =
    (recent ? "最近的对话：\n" + recent + "\n\n" : "") + "学员刚刚发来新消息，请以角色身份回复。";
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 90000);
  try {
    const url = char.llm.baseURL.replace(/\/+$/, "") + "/chat/completions";
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + char.llm.apiKey,
      },
      signal: ctrl.signal,
      body: JSON.stringify({
        model: char.llm.model,
        temperature: 0.9,
        messages: [
          { role: "system", content: sys },
          { role: "user", content: user },
        ],
      }),
    });
    if (!res.ok)
      throw Error("接口返回 " + res.status + "：" + (await res.text()).slice(0, 120));
    const data = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const text = (data.choices?.[0]?.message?.content || "").trim();
    if (!text) throw Error("接口返回了空内容");
    return text;
  } finally {
    window.clearTimeout(timer);
  }
}

export function courseSummary(): string {
  return SYLLABUS.order
    .map((lid) => {
      const l = LESSONS[lid];
      if (!l) return "";
      const pts = l.facts.slice(0, 3).join("；");
      return `${l.ch}-${l.title}：${pts}`;
    })
    .filter(Boolean)
    .join("\n");
}

// ---------- 揭示时间线：记录每条消息「实际被点开」的时间，渲染按真实顺序排 ----------
const REVEAL_PREFIX = "agent101.reveallog.";

export function loadRevealLog(workId: string): { id: string; t: string }[] {
  try {
    const raw = JSON.parse(localStorage.getItem(REVEAL_PREFIX + workId) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

// update() 时调用：runtime.unlocked 里出现的新 id 记入时间线
// （旧进度首次迁移时 t 记为空串，排序回落到消息自带时间，保持原顺序）
function pushLog(workId: string, id: string, t: string) {
  const log = loadRevealLog(workId);
  log.push({ id, t });
  localStorage.setItem(REVEAL_PREFIX + workId, JSON.stringify(log));
}

export function logReveals(workId: string, unlocked: string[]) {
  if (!unlocked.length) return;
  const log = loadRevealLog(workId);
  const seen = new Set(log.map((r) => r.id));
  const fresh = unlocked.filter((id) => !seen.has(id));
  if (!fresh.length) return;
  const t = log.length === 0 ? "" : nowTime();
  for (const id of fresh) pushLog(workId, id, t);
}

// 自由聊天消息进同一条时间线（排序用：日志顺序 = 真实先后）
// 幂等：同一条消息（如回复的预留位）只记一次
export function logChatItem(workId: string, id: string) {
  const log = loadRevealLog(workId);
  if (log.some((r) => r.id === id)) return;
  pushLog(workId, id, nowTime());
}

// 退掉预留位（回复生成失败时），避免占住时间线位置
export function unlogChatItem(workId: string, id: string) {
  const log = loadRevealLog(workId);
  const next = log.filter((r) => r.id !== id);
  if (next.length !== log.length)
    localStorage.setItem(REVEAL_PREFIX + workId, JSON.stringify(next));
}
