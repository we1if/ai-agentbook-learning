import { NativeComposer } from "./DeviceSystem";
import { useSkinState } from "./skinState";
import { useRef, useState } from "react";
import {
  ChevronLeft,
  Plus,
  CirclePlus,
  Search,
  MessageCircle,
  Users,
  Compass,
  User,
  Camera,
  Phone,
  Video,
  Settings,
  Heart,
  Send,
  Home,
  Play,
  Bookmark,
  MoreHorizontal,
  Mic,
  Smile,
  Grid,
  CheckCheck,
  AtSign,
  Star,
  Music,
  Image as ImageIcon,
  Layers,
  ShoppingBag,
} from "lucide-react";
import { safeMedia, type Item, type Runtime, type UiValue } from "./schema";
import {
  appendChat,
  chatReply,
  logChatItem,
  unlogChatItem,
  courseSummary,
  LESSONS,
  loadChat,
  nowTime,
  SYLLABUS,
  fileToAvatar,
  lessonLearned,
  loadChars,
  loadGens,
  removeGens,
  saveChars,
  type CustomChar,
} from "./agent101-custom";
export type SkinProps = {
  ui?: Record<string, UiValue>;
  onUi?: (key: string, value: UiValue) => void;
  appId?: string;
  owner?: string;
  virtualTime?: string;
  virtualDate?: string;
  name: string;
  items: Item[];
  creator: boolean;
  onRead: (id: string) => void;
  onItem: (i: Item) => void;
  onAdd: () => void;
  onBack: () => void;
  thread: string;
  onThread: (s: string) => void;
  onJump?: (nodeId: string) => void;
  onAddFriend?: (thread: string) => void;
  onCustomLesson?: (lessonId: string) => void;
  onNickOpen?: () => void;
  onCustomThreadOpen?: (name: string) => void;
  revealT?: Map<string, number>;
  revealTime?: Map<string, string>;
  workId?: string;
  customStatus?: {
    name: string;
    lessonId: string;
    state: "loading" | "error";
    msg?: string;
  } | null;
  state?: Runtime;
};
function Avatar({
  name,
  round = false,
  src = "",
}: {
  name: string;
  round?: boolean;
  src?: string;
}) {
  return (
    <span className={`skin-avatar ${round ? "round" : ""}`}>
      {safeMedia(src)?.startsWith("data:image/") ? (
        <img src={safeMedia(src)} alt="" />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  );
}
function ItemMedia({ item }: { item: Item }) {
  const src = safeMedia(item.media);
  return src ? (
    item.kind === "audio" ? (
      <audio controls src={src} />
    ) : item.kind === "video" ? (
      <video controls playsInline src={src} />
    ) : (
      <img loading="lazy" alt={item.title} src={src} />
    )
  ) : (
    <div className="skin-photo">
      <span>{item.title}</span>
    </div>
  );
}
function MessageList({
  items,
  creator,
  onItem,
  onRead,
  whatsapp = false,
  onAvatar,
}: {
  items: Item[];
  creator: boolean;
  onItem: (i: Item) => void;
  onRead: (id: string) => void;
  whatsapp?: boolean;
  onAvatar?: (name: string) => void;
}) {
  return (
    <div className={`skin-messages ${whatsapp ? "wa-wallpaper" : ""}`}>
      <div className="skin-date">{items[0]?.time.slice(0, 10)}</div>
      {items.map((i) => (
        <div
          key={i.id}
          className={`skin-message ${i.outgoing ? "outgoing" : ""}`}
        >
          {!whatsapp && !i.outgoing && (
            onAvatar ? (
              <span className="av-edit" title="点击更换头像" onClick={(e) => { e.stopPropagation(); onAvatar(i.sender); }}>
                <Avatar name={i.sender} src={i.avatar} />
              </span>
            ) : (
              <Avatar name={i.sender} src={i.avatar} />
            )
          )}
          <button
            className="skin-bubble"
            onClick={() => (creator ? onItem(i) : onRead(i.id))}
          >
            {["image", "audio", "video"].includes(i.kind) ? (
              <ItemMedia item={i} />
            ) : i.kind === "transfer" ? (
              <div className="skin-transfer">
                ¥ {i.body}
                <small>转账记录 · 虚构</small>
              </div>
            ) : (
              i.body
            )}
            <small className={whatsapp ? undefined : "wx-message-time"}>
              {i.time.slice(-5)}{" "}
              {whatsapp && i.outgoing && <CheckCheck size={11} />}
            </small>
          </button>
          {!whatsapp && i.outgoing &&
            (onAvatar ? (
              <span className="av-edit" title="点击更换头像" onClick={(e) => { e.stopPropagation(); onAvatar(i.sender); }}>
                <Avatar name={i.sender} src={i.avatar} />
              </span>
            ) : (
              <Avatar name={i.sender} src={i.avatar} />
            ))}
        </div>
      ))}
    </div>
  );
}
function Compose({
  creator,
  onAdd,
  wa = false,
}: {
  creator: boolean;
  onAdd: () => void;
  wa?: boolean;
}) {
  return (
    <div className={`skin-compose ${wa ? "wa-compose" : ""}`}>
      {wa ? <Plus size={20} /> : <Mic size={20} />}
      <NativeComposer creator={creator} onAdd={onAdd} />

      <Smile size={21} />
      {wa ? <Mic size={20} /> : <Plus size={22} />}
    </div>
  );
}
export function WeChatSkin(p: SkinProps) {
  const [tab, setTab] = useState("微信"),
    [query, setQuery] = useState(""),
    [moments, setMoments] = useState(false),
    [menu, setMenu] = useState(false),
    [searchOpen, setSearchOpen] = useState(false),
    [utility, setUtility] = useState("");
  const [readThreads, setReadThreads] = useSkinState<string[]>(
    p,
    "readThreads",
    [],
  );
  const [avatarsRaw, setAvatarsRaw] = useSkinState<string>(
    p,
    "avatarsJson",
    "{}",
  );
  const [chars, setChars] = useState<CustomChar[]>(() => loadChars());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fName, setFName] = useState("");
  const [fPersona, setFPersona] = useState("");
  const [fBase, setFBase] = useState("");
  const [fKey, setFKey] = useState("");
  const [fModel, setFModel] = useState("");
  const [fAvatar, setFAvatar] = useState("");
  const [formErr, setFormErr] = useState("");
  const formFileRef = useRef<HTMLInputElement>(null);
  const isCustomThread = chars.some((c) => c.name === p.thread);
  const c0 = chars.find((c) => c.name === p.thread);
  const openCreate = () => {
    setEditingId(null);
    setFName("");
    setFPersona("");
    setFBase("");
    setFKey("");
    setFModel("");
    setFAvatar("");
    setFormErr("");
    setUtility("创建角色");
  };
  const openEdit = (c: CustomChar) => {
    setEditingId(c.id);
    setFName(c.name);
    setFPersona(c.persona);
    setFBase(c.llm.baseURL);
    setFKey(c.llm.apiKey);
    setFModel(c.llm.model);
    setFAvatar(avatars[c.name] || "");
    setFormErr("");
    setUtility("创建角色");
  };
  const saveForm = () => {
    const name = fName.trim();
    if (!name) { setFormErr("角色名不能为空"); return; }
    const builtin = ["尼克·王尔德", "朱迪·霍普斯"];
    if (builtin.includes(name)) { setFormErr("这个名字和内置角色重了，换一个"); return; }
    if (chars.some((c) => c.name === name && c.id !== editingId)) { setFormErr("已有同名角色"); return; }
    if (!fBase.trim() || !fModel.trim()) { setFormErr("LLM 接口地址和模型名要填（还没有 key 可以先随便填，备课时会报错）"); return; }
    const id = editingId ?? "c" + Date.now().toString(36);
    const old = chars.find((c) => c.id === editingId);
    const next: CustomChar[] = editingId
      ? chars.map((c) => (c.id === editingId
          ? { ...c, name, persona: fPersona, llm: { baseURL: fBase.trim(), apiKey: fKey, model: fModel.trim() } }
          : c))
      : [...chars, { id, name, persona: fPersona, llm: { baseURL: fBase.trim(), apiKey: fKey, model: fModel.trim() }, createdAt: Date.now() }];
    saveChars(next);
    setChars(next);
    const nextAv = { ...avatars };
    if (old && old.name !== name) delete nextAv[old.name];
    if (fAvatar) nextAv[name] = fAvatar;
    setAvatarsRaw(JSON.stringify(nextAv));
    setUtility("添加朋友");
  };
  const delChar = () => {
    if (!editingId) return;
    if (!window.confirm("删除该角色？其已生成的课程内容也会一并删除。")) return;
    const next = chars.filter((c) => c.id !== editingId);
    saveChars(next);
    setChars(next);
    removeGens(editingId);
    setUtility("添加朋友");
  };
  const avatars: Record<string, string> = (() => {
    try {
      return JSON.parse(avatarsRaw || "{}") as Record<string, string>;
    } catch {
      return {};
    }
  })();

  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [chatTick, setChatTick] = useState(0);
  const [chatErr, setChatErr] = useState("");
  const sendChat = () => {
    const text = chatInput.trim();
    if (!text || chatBusy || !c0) return;
    const idx = loadChat(c0.id).length;
    const myId = "chat-" + c0.id + "-" + idx;
    // 预留回复的位置：回复按「提问时」排，不受生成耗时影响
    const replyId = "chat-" + c0.id + "-" + (idx + 1);
    appendChat(c0.id, { who: "me", body: text, time: nowTime() });
    if (p.workId) logChatItem(p.workId, myId);
    if (p.workId) logChatItem(p.workId, replyId);
    setChatInput("");
    setChatBusy(true);
    setChatTick((v) => v + 1);
    void (async () => {
      try {
        const reply = await chatReply(c0, loadChat(c0.id), courseSummary());
        appendChat(c0.id, { who: "char", body: reply, time: nowTime() });
        if (p.workId) logChatItem(p.workId, replyId);
        setChatErr("");
      } catch (e) {
        if (p.workId) unlogChatItem(p.workId, replyId);
        setChatErr(String(e).slice(0, 120));
      } finally {
        setChatBusy(false);
        setChatTick((v) => v + 1);
      }
    })();
  };
  // 课程消息 + 自由聊天消息合并（聊天条目存 localStorage，随页面刷新可用）
  const threadItems = p.items
    .filter((i) => i.title === p.thread && !i.folder)
    .map((i) => (avatars[i.sender] ? { ...i, avatar: avatars[i.sender] } : i));
  const chatItems: Item[] = c0
    ? loadChat(c0.id).map((m, i) => ({
        id: "chat-" + c0.id + "-" + i,
        title: c0.name,
        body: m.body,
        richText: "",
        meta: {},
        time: m.time,
        sender: m.who === "me" ? "我" : c0.name,
        avatar: avatars[m.who === "me" ? "我" : c0.name] || "",
        kind: "text",
        media: "",
        hidden: false,
        unlock: "",
        password: "",
        folder: "",
        favorite: false,
        outgoing: m.who === "me",
        read: true,
        likes: 0,
        comments: [],
        timeline: "reality",
      }))
    : [];
  const fileRef = useRef<HTMLInputElement>(null);
  const pendingName = useRef("");
  const [avatarToast, setAvatarToast] = useState("");
  const toastTimer = useRef<number | undefined>(undefined);
  const editAvatar = (name: string) => {
    pendingName.current = name;
    fileRef.current?.click();
  };
  const readAvatar = (file?: File) => {
    if (!file || !pendingName.current) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        const url = canvas.toDataURL("image/jpeg", 0.85);
        setAvatarsRaw(JSON.stringify({ ...avatars, [pendingName.current]: url }));
        setAvatarToast("头像已更换");
        window.clearTimeout(toastTimer.current);
        toastTimer.current = window.setTimeout(() => setAvatarToast(""), 1600);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };
  const conversations = [
    ...new Set([
      ...p.items
        .filter((i) => !["朋友圈", "我", "课程目录", "添加朋友"].includes(i.folder))
        .map((i) => i.title),
      ...chars.map((c) => c.name),
    ]),
  ];
  const contacts = [
    ...new Set(p.items.map((i) => i.sender).filter((s) => s !== "我")),
  ];
  const posts = p.items.filter(
    (i) => i.folder === "朋友圈" || i.kind === "post",
  );
  return (
    <div
      className="wechat-ui independent-skin"
      data-tab={tab}
      data-thread={!!p.thread}
      data-moments={moments}
      data-utility={!!utility}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        style={{ display: "none" }}
        onChange={(e) => {
          readAvatar(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {avatarToast && <div className="wx-avatar-toast">{avatarToast}</div>}
      <div className="app-nav wx-nav">
        <button
          aria-label={utility || p.thread || moments ? "返回" : "收藏"}
          onClick={() =>
            utility
              ? setUtility("")
              : p.thread
                ? p.onThread("")
                : moments
                  ? setMoments(false)
                  : setUtility("收藏")
          }
        >
          {utility || p.thread || moments ? (
            <ChevronLeft size={22} />
          ) : (
            <Star size={22} />
          )}
        </button>
        <strong>
          {utility ||
            p.thread ||
            (moments ? "朋友圈" : tab === "微信" ? p.name : tab)}
        </strong>
        <button
          aria-label={
            p.creator ? "新增内容" : p.thread ? "聊天详情" : "微信菜单"
          }
          onClick={
            p.creator
              ? p.onAdd
              : () => (p.thread ? setUtility("聊天信息") : setMenu(!menu))
          }
        >
          {p.thread ? <MoreHorizontal size={22} /> : <CirclePlus size={22} />}
        </button>
      </div>
      {menu && (
        <div className="wx-popup-menu" role="menu">
          {["搜索", "发起群聊", "添加朋友", "扫一扫", "收付款"].map((label) => (
            <button
              role="menuitem"
              key={label}
              onClick={() => {
                setMenu(false);
                if (label === "搜索") {
                  setSearchOpen(true);
                } else setUtility(label);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {utility ? (
        <div className="skin-scroll wx-utility">
          {utility === "聊天信息" && (
            <div className="wx-members">
              {[
                ...new Set(
                  p.items
                    .filter((i) => i.title === p.thread && i.sender)
                    .map((i) => i.sender),
                ),
              ].map((name) => (
                <div key={name}>
                  <span
                    className="av-edit"
                    title="点击更换头像"
                    onClick={() => editAvatar(name)}
                  >
                    <Avatar
                      name={name}
                      src={avatars[name] || p.items.find((i) => i.sender === name)?.avatar}
                    />
                  </span>
                  <small>{name}</small>
                </div>
              ))}
            </div>
          )}
          {utility === "聊天信息" &&
            p.items.some((i) => i.folder === "课程目录") && (
            <button className="wx-discovery" onClick={() => setUtility("课程目录")}>
              课程目录<span>›</span>
            </button>
          )}
          {utility === "添加朋友" &&
            p.items
              .filter((i) => i.folder === "添加朋友" && i.id !== "af-more")
              .map((i) => {
                const can = Boolean(i.meta?.thread);
                return (
                  <button
                    key={i.id}
                    className="wx-friend"
                    onClick={() => {
                      if (can) {
                        setUtility("");
                        p.onAddFriend?.(String(i.meta?.thread));
                      }
                    }}
                  >
                    <span
                      className="av-edit"
                      title="点击更换头像"
                      onClick={(e) => {
                        e.stopPropagation();
                        editAvatar(i.title);
                      }}
                    >
                      <Avatar name={i.title} src={avatars[i.title]} round />
                    </span>
                    <span className="wx-friend-fx">
                      <span className="wx-friend-name">{i.title}</span>
                      <span className="wx-friend-bio">{i.body}</span>
                    </span>
                    <span
                      className="wx-friend-tag"
                      style={{ color: can ? "#1aad19" : "#9aa8bd" }}
                    >
                      {can ? "添加" : "敬请期待"}
                    </span>
                  </button>
                );
              })}
          {utility === "添加朋友" &&
            chars.map((c) => (
              <button
                key={c.id}
                className="wx-friend"
                onClick={() => {
                  setUtility("");
                  p.onAddFriend?.(c.name);
                }}
              >
                <span
                  className="av-edit"
                  title="点击更换头像"
                  onClick={(e) => {
                    e.stopPropagation();
                    editAvatar(c.name);
                  }}
                >
                  <Avatar name={c.name} src={avatars[c.name]} round />
                </span>
                <span className="wx-friend-fx">
                  <span className="wx-friend-name">{c.name}</span>
                  <span className="wx-friend-bio">自定义讲师 · {c.llm.model || "未配置模型"}</span>
                </span>
                <span
                  className="wx-mini-btn"
                  role="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openEdit(c);
                  }}
                >
                  编辑
                </span>
              </button>
            ))}
          {utility === "添加朋友" && (
            <button className="wx-friend" onClick={openCreate}>
              <span className="wx-friend-fx">
                <span className="wx-friend-name">＋ 自定义角色</span>
                <span className="wx-friend-bio">写一个人设 prompt、接上 LLM，让它照同一份大纲给你讲课</span>
              </span>
            </button>
          )}
          {utility === "创建角色" && (
            <div className="wx-form">
              <button
                type="button"
                className="wx-form-avatar"
                onClick={() => formFileRef.current?.click()}
              >
                <Avatar name={fName || "角"} src={fAvatar} round />
                <span>点击设置头像</span>
              </button>
              <label>
                名字
                <input
                  value={fName}
                  onChange={(e) => setFName(e.target.value)}
                  placeholder="角色名（会作为微信联系人出现）"
                />
              </label>
              <label>
                人设 prompt（性格、说话风格、口头禅……）
                <textarea
                  rows={5}
                  value={fPersona}
                  onChange={(e) => setFPersona(e.target.value)}
                  placeholder="越具体越好：身份、说话风格、口头禅、怎么称呼学员、爱用什么打比方。例：你是《三国演义》里的诸葛亮，说话文雅爱引经据典，称学员为主公，一律用战争军务打比方。"
                />
              </label>
              <label>
                LLM 接口地址（OpenAI 兼容）
                <input
                  value={fBase}
                  onChange={(e) => setFBase(e.target.value)}
                  placeholder="https://api.deepseek.com/v1"
                />
              </label>
              <label>
                API key
                <input
                  type="password"
                  value={fKey}
                  onChange={(e) => setFKey(e.target.value)}
                  placeholder="只存在本机浏览器里"
                />
              </label>
              <label>
                模型名
                <input
                  value={fModel}
                  onChange={(e) => setFModel(e.target.value)}
                  placeholder="deepseek-chat"
                />
              </label>
              {formErr && <p className="wx-form-err">{formErr}</p>}
              <div className="wx-form-actions">
                <button onClick={saveForm}>保存</button>
                {editingId && <button onClick={delChar}>删除</button>}
                <button onClick={() => setUtility("添加朋友")}>取消</button>
              </div>
            </div>
          )}
          <input
            ref={formFileRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) fileToAvatar(f).then(setFAvatar).catch((err) => setFormErr(String(err)));
              e.target.value = "";
            }}
          />
          {utility === "课程目录" && isCustomThread &&
            SYLLABUS.order.map((lid) => {
              const spec = LESSONS[lid];
              const done = lessonLearned(lid, p.state?.completed ?? []);
              const c0 = chars.find((c) => c.name === p.thread);
              const has = c0 ? Boolean(loadGens(c0.id)[lid]) : false;
              return (
                <button
                  key={lid}
                  className="wx-friend"
                  onClick={() => p.onCustomLesson?.(lid)}
                >
                  <span className="wx-friend-fx">
                    <span className="wx-friend-name">{spec.title}</span>
                    <span className="wx-friend-bio">{spec.src}</span>
                  </span>
                  <span
                    className="wx-friend-tag"
                    style={{ color: done ? "#8a97a8" : "#1aad19" }}
                  >
                    {done ? "已学 · 复习" : has ? "继续" : "备课"}
                  </span>
                </button>
              );
            })}
          {utility === "课程目录" && isCustomThread && (
            <p className="skin-empty">以上是大纲里已有的课；其余章节大纲制作中，做好后这里会自动出现</p>
          )}
          {utility !== "添加朋友" && !(utility === "课程目录" && isCustomThread) &&
            p.items
            .filter((i) => i.folder === utility)
            .map((i) => (
              <button
                key={i.id}
                className="wx-discovery"
                onClick={() => { if (i.meta?.jump && p.onJump) { setUtility(""); p.onJump(i.meta.jump); } else p.onItem(i); }}
              >
                {i.title}
                <span>›</span>
              </button>
            ))}
          {!p.items.some((i) => i.folder === utility) &&
            utility !== "聊天信息" && <p className="skin-empty">暂无内容</p>}
        </div>
      ) : p.thread ? (
        <>
          <MessageList
            items={[...threadItems, ...chatItems].sort((a, b) => {
              const ka = p.revealT?.get(a.id);
              const kb = p.revealT?.get(b.id);
              if (ka !== undefined && kb !== undefined) return ka - kb;
              // 一方没有日志条目（时间线功能之前的旧消息）：按时间比，不再一律沉底
              const ta =
                ka !== undefined ? p.revealTime?.get(a.id) || "" : a.time || "";
              const tb =
                kb !== undefined ? p.revealTime?.get(b.id) || "" : b.time || "";
              if (ta !== tb) return ta < tb ? -1 : 1;
              if (ka !== undefined) return -1;
              if (kb !== undefined) return 1;
              return 0;
            })}
            creator={p.creator}
            onItem={p.onItem}
            onRead={p.onRead}
            onAvatar={editAvatar}
          />
          {p.thread && p.customStatus && p.customStatus.name === p.thread && (
            <div className="wx-gen-note">
              {p.customStatus.state === "loading"
                ? "正在备课，请稍候…（按课生成，通常几秒到几十秒）"
                : "备课失败：" + (p.customStatus.msg || "未知错误")}
              {p.customStatus.state === "error" && (
                <button onClick={() => p.onCustomLesson?.(p.customStatus!.lessonId)}>重试</button>
              )}
            </div>
          )}
          {isCustomThread && c0 ? (
            <div className="wx-chat-input" data-tick={chatTick}>
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") sendChat();
                }}
                placeholder={"问" + c0.name + "点什么，直接打字…"}
                disabled={chatBusy}
              />
              <button
                onClick={sendChat}
                disabled={chatBusy || !chatInput.trim()}
                aria-label="发送"
              >
                <Send size={17} />
              </button>
            </div>
          ) : (
            <Compose creator={p.creator} onAdd={p.onAdd} />
          )}
          {chatErr && <div className="wx-gen-note">提问失败：{chatErr}</div>}
        </>
      ) : moments ? (
        <div className="wx-moments">
          <div className="wx-moment-cover">
            <Camera size={32} />
            <span>朋友圈</span>
          </div>
          {posts.map((i) => (
            <button
              key={i.id}
              className="wx-moment-post"
              onClick={() => p.onItem(i)}
            >
              <Avatar name={i.sender} />
              <div>
                <strong>{i.sender}</strong>
                <p>{i.body}</p>
                {i.media && <ItemMedia item={i} />}
                <small>{i.time}</small>
              </div>
            </button>
          ))}
          {!posts.length && <p className="skin-empty">暂无朋友圈动态</p>}
          {p.creator && (
            <button className="phone-add" onClick={p.onAdd}>
              添加朋友圈动态
            </button>
          )}
        </div>
      ) : (
        <div className="skin-scroll">
          {tab === "微信" ? (
            <>
              {searchOpen && (
                <label className="wx-search">
                  <Search size={14} />
                  <input
                    aria-label="搜索微信内容"
                    placeholder="搜索"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              )}
              {conversations
                .filter(
                  (t) =>
                    t.includes(query) ||
                    p.items.some(
                      (i) => i.title === t && i.body.includes(query),
                    ),
                )
                .map((t) => {
                  const list = p.items.filter(
                    (i) => i.title === t && !i.folder,
                  );
                  const cChar = chars.find((c) => c.name === t);
                  const chat = cChar ? loadChat(cChar.id) : [];
                  const lastChat = chat.at(-1);
                  const lastStory = list.at(-1);
                  const last =
                    (lastChat && (!lastStory || lastChat.time > lastStory.time)
                      ? {
                          avatar: "",
                          body: lastChat.body,
                          time: lastChat.time,
                          outgoing: lastChat.who === "me",
                        }
                      : lastStory) || {
                      avatar: "",
                      body: "（点开继续课程）",
                      time: "",
                      outgoing: false,
                    };
                  return (
                    <button
                      className="wx-chat-row"
                      key={t}
                      onClick={() => {
                        setReadThreads((v) => (v.includes(t) ? v : [...v, t]));
                        p.onThread(t);
                        p.onRead(t);
                      }}
                    >
                      <span className="wx-chat-avatar">
                        <Avatar name={t} src={avatars[t] || last.avatar} />
                        {!readThreads.includes(t) &&
                          list.some((i) => !i.read) && (
                            <b className="wx-unread">
                              {list.filter((i) => !i.read).length}
                            </b>
                          )}
                      </span>
                      <div>
                        <strong>{t}</strong>
                        <p>{last.body}</p>
                      </div>
                      <time>{last.time.slice(-5)}</time>
                    </button>
                  );
                })}
              {!conversations.length && <p className="skin-empty">暂无聊天</p>}
            </>
          ) : tab === "通讯录" ? (
            <>
              <div className="wx-section-label">联系人</div>
              {contacts.map((c) => (
                <button
                  key={c}
                  className="wx-contact"
                  onClick={() => {
                    const item = p.items.find((i) => i.sender === c);
                    if (item) {
                      p.onThread(item.title);
                      p.onRead(item.title);
                    }
                  }}
                >
                  <span
                    className="av-edit"
                    title="点击更换头像"
                    onClick={(e) => {
                      e.stopPropagation();
                      editAvatar(c);
                    }}
                  >
                    <Avatar
                      name={c}
                      src={avatars[c] || p.items.find((i) => i.sender === c)?.avatar}
                    />
                  </span>
                  {c}
                </button>
              ))}
            </>
          ) : tab === "发现" ? (
            <div className="wx-discover-groups">
              {[
                [Camera, "朋友圈", "#26a958"],
                [Play, "视频号", "#fa9d3b"],
                [Music, "听一听", "#fa5151"],
              ].map(([Icon, label, color]) => {
                const Glyph = Icon as typeof Camera;
                return (
                  <button
                    key={String(label)}
                    className="wx-discovery"
                    onClick={() =>
                      label === "朋友圈"
                        ? setMoments(true)
                        : setUtility(String(label))
                    }
                  >
                    <Glyph size={22} style={{ color: String(color) }} />
                    {String(label)}
                    <span>›</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="wx-profile">
                <span
                  className="av-edit"
                  title="点击更换头像"
                  onClick={() => editAvatar("我")}
                >
                  <Avatar
                    name={p.owner || "机主"}
                    src={avatars[p.owner || "机主"] || avatars["我"]}
                  />
                </span>
                <div>
                  <h2>{p.owner || "机主"}</h2>
                  <small>微信号：未设置</small>
                  <button
                    className="wx-profile-status"
                    onClick={() => setUtility("状态")}
                  >
                    ＋ 状态
                  </button>
                </div>
              </div>
              <div className="wx-profile-menu">
                {[
                  [MessageCircle, "服务", "#07c160"],
                  [Layers, "收藏", "#e8a828"],
                  [ImageIcon, "朋友圈", "#3a9bd9"],
                  [Layers, "作品", "#329dd8"],
                  [ShoppingBag, "小店与卡包", "#ed7c59"],
                  [Smile, "表情", "#f7b900"],
                  [Settings, "设置", "#1696d2"],
                ].map(([Icon, label, color]) => {
                  const Glyph = Icon as typeof Settings;
                  return (
                    <button
                      key={String(label)}
                      className="wx-discovery"
                      onClick={() =>
                        label === "朋友圈"
                          ? setMoments(true)
                          : setUtility(String(label))
                      }
                    >
                      <Glyph size={22} style={{ color: String(color) }} />
                      {String(label)}
                      <span>›</span>
                    </button>
                  );
                })}
              </div>
              {p.items
                .filter((i) => i.folder === "我")
                .map((i) => (
                  <button
                    className="wx-discovery"
                    key={i.id}
                    onClick={() => p.onItem(i)}
                  >
                    <User size={18} />
                    {i.title}
                    <span>›</span>
                  </button>
                ))}
              {p.creator && (
                <button className="phone-add" onClick={p.onAdd}>
                  编辑个人资料内容
                </button>
              )}
            </>
          )}
        </div>
      )}
      {!p.thread && !moments && !utility && (
        <nav className="wx-bottom">
          {[
            { label: "微信", icon: MessageCircle },
            { label: "通讯录", icon: Users },
            { label: "发现", icon: Compass },
            { label: "我", icon: User },
          ].map((t) => (
            <button
              className={tab === t.label ? "selected" : ""}
              key={t.label}
              onClick={() => setTab(t.label)}
            >
              <t.icon size={21} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
export function WhatsAppSkin(p: SkinProps) {
  const [tab, setTab] = useState("聊天"),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("全部");
  const tabs = [
    { label: "动态", icon: Compass },
    { label: "通话", icon: Phone },
    { label: "社区", icon: Users },
    { label: "聊天", icon: MessageCircle },
    { label: "设置", icon: Settings },
  ];
  const conversations = [
    ...new Set(
      p.items
        .filter((i) => !["动态", "通话", "社区", "设置"].includes(i.folder))
        .filter((i) => filter !== "未读" || !i.read)
        .map((i) => i.title),
    ),
  ];
  const name = tab === "聊天" ? p.name : tab;
  return (
    <div className="whatsapp-ui independent-skin">
      <div className="app-nav wa-nav">
        <button
          aria-label="返回"
          onClick={() => (p.thread ? p.onThread("") : p.onBack())}
        >
          <ChevronLeft size={22} />
        </button>
        <strong>{p.thread || name}</strong>
        <button
          aria-label={p.creator ? "新增内容" : "搜索内容"}
          onClick={
            p.creator
              ? p.onAdd
              : () =>
                  document
                    .querySelector<HTMLInputElement>(".wa-search input")
                    ?.focus()
          }
        >
          {p.creator ? <Plus size={21} /> : <Search size={20} />}
        </button>
      </div>
      {p.thread ? (
        <>
          <div className="wa-thread-profile">
            <button aria-label="返回聊天列表" onClick={() => p.onThread("")}>
              <ChevronLeft size={23} />
            </button>
            <Avatar
              name={p.thread}
              src={p.items.find((i) => i.title === p.thread)?.avatar}
              round
            />
            <div>
              <strong>{p.thread}</strong>
              <small>联系人</small>
            </div>
            <Video size={18} />
            <Phone size={17} />
          </div>
          <MessageList
            items={p.items.filter((i) => i.title === p.thread)}
            creator={p.creator}
            onItem={p.onItem}
            onRead={p.onRead}
            whatsapp
          />
          <Compose creator={p.creator} onAdd={p.onAdd} wa />
        </>
      ) : (
        <div className="skin-scroll">
          <h1 className="wa-large-title">{tab}</h1>
          {tab === "聊天" ? (
            <>
              <label className="wa-search">
                <Search size={16} />
                <input
                  placeholder="搜索"
                  aria-label="搜索WhatsApp"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
              <div className="wa-filters">
                {["全部", "未读", "群组"].map((f) => (
                  <button
                    key={f}
                    className={filter === f ? "selected" : ""}
                    onClick={() => setFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {conversations
                .filter((t) => t.includes(query))
                .filter(
                  (t) =>
                    filter !== "群组" ||
                    p.items.some((i) => i.title === t && i.folder === "群组"),
                )
                .map((t) => {
                  const last = p.items.filter((i) => i.title === t).at(-1)!;
                  return (
                    <button
                      className="wa-chat-row"
                      key={t}
                      onClick={() => {
                        p.onThread(t);
                        p.onRead(t);
                      }}
                    >
                      <Avatar name={t} src={last.avatar} round />
                      <div>
                        <strong>{t}</strong>
                        <p>
                          {last.outgoing && <CheckCheck size={12} />}{" "}
                          {last.body}
                        </p>
                      </div>
                      <time>{last.time.slice(-5)}</time>
                    </button>
                  );
                })}
            </>
          ) : tab === "设置" ? (
            <>
              <div className="wa-settings-profile">
                <Avatar name="我" round />
                <h2>个人资料</h2>
              </div>
              {p.items
                .filter((i) => i.folder === "设置")
                .map((i) => (
                  <button
                    key={i.id}
                    className="wa-record"
                    onClick={() => p.onItem(i)}
                  >
                    {i.title}
                    <span>›</span>
                  </button>
                ))}
            </>
          ) : (
            <>
              {tab === "动态" && (
                <div className="wa-status">
                  <Avatar name="我" round />
                  <span>我的状态</span>
                  {p.creator && (
                    <button aria-label="添加状态" onClick={p.onAdd}>
                      <Plus size={17} />
                    </button>
                  )}
                </div>
              )}
              {p.items
                .filter(
                  (i) =>
                    i.folder === tab || (tab === "通话" && i.kind === "call"),
                )
                .map((i) => (
                  <button
                    className="wa-record"
                    key={i.id}
                    onClick={() => p.onItem(i)}
                  >
                    <Avatar name={i.sender} src={i.avatar} round />
                    <div>
                      <strong>{i.title}</strong>
                      <p>{i.body}</p>
                    </div>
                    <span>
                      {tab === "通话" ? (
                        <Phone size={17} />
                      ) : (
                        <ChevronLeft size={15} />
                      )}
                    </span>
                  </button>
                ))}
              {!p.items.some((i) => i.folder === tab) && (
                <p className="skin-empty">暂无{tab}内容</p>
              )}
            </>
          )}
          {p.creator && (
            <button className="phone-add" onClick={p.onAdd}>
              添加{tab === "聊天" ? "聊天" : tab}内容
            </button>
          )}
        </div>
      )}
      {!p.thread && (
        <nav className="wa-bottom">
          {tabs.map((t) => (
            <button
              className={tab === t.label ? "selected" : ""}
              key={t.label}
              onClick={() => setTab(t.label)}
            >
              <t.icon size={20} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
export function InstagramSkin(p: SkinProps) {
  const [tab, setTab] = useState("首页"),
    [dm, setDm] = useState(false),
    [query, setQuery] = useState(""),
    [likes, setLikes] = useSkinState<string[]>(p, "likes", []),
    [saved, setSaved] = useSkinState<string[]>(p, "saved", []),
    [showSaved, setShowSaved] = useState(false);
  const posts = p.items.filter(
      (i) =>
        i.kind === "post" ||
        !["私信", "Story", "Reels", "个人主页"].includes(i.folder),
    ),
    stories = p.items.filter((i) => i.folder === "Story"),
    reels = p.items.filter((i) => i.kind === "video" || i.folder === "Reels"),
    messages = p.items.filter((i) => i.folder === "私信");
  const tabs = [
    { label: "首页", icon: Home },
    { label: "搜索", icon: Search },
    { label: "Reels", icon: Play },
    { label: "个人主页", icon: User },
  ];
  const shown = (
    showSaved ? posts.filter((i) => saved.includes(i.id)) : posts
  ).filter((i) => (i.title + i.body + i.sender).includes(query));
  return (
    <div className="instagram-ui independent-skin">
      <div className="app-nav ig-nav">
        <button
          aria-label="返回"
          onClick={() => (dm ? setDm(false) : p.onBack())}
        >
          <ChevronLeft size={22} />
        </button>
        <strong>{dm ? "私信" : p.name}</strong>
        <div>
          {p.creator && (
            <button aria-label="新增内容" onClick={p.onAdd}>
              <Plus size={21} />
            </button>
          )}
          <button aria-label="Instagram 私信" onClick={() => setDm(!dm)}>
            <Send size={20} />
          </button>
        </div>
      </div>
      <div className="skin-scroll ig-scroll">
        {dm ? (
          <>
            {messages.map((i) => (
              <button
                key={i.id}
                className="ig-dm-row"
                onClick={() => p.onItem(i)}
              >
                <Avatar name={i.sender} round />
                <div>
                  <strong>{i.sender}</strong>
                  <p>{i.body}</p>
                </div>
              </button>
            ))}
            {!messages.length && <p className="skin-empty">暂无私信</p>}
            {p.creator && (
              <button className="phone-add" onClick={p.onAdd}>
                添加私信
              </button>
            )}
          </>
        ) : tab === "首页" ? (
          <>
            <div className="ig-stories">
              <button
                className="ig-story"
                onClick={
                  p.creator
                    ? p.onAdd
                    : () => {
                        if (stories[0]) p.onItem(stories[0]);
                      }
                }
                disabled={!p.creator && !stories.length}
              >
                <span>
                  <Avatar name="我" round />
                </span>
                <small>你的快拍</small>
              </button>
              {stories.map((i) => (
                <button
                  key={i.id}
                  className="ig-story"
                  onClick={() => p.onItem(i)}
                >
                  <span>
                    <Avatar name={i.sender} round />
                  </span>
                  <small>{i.sender}</small>
                </button>
              ))}
            </div>
            {posts.map((i) => (
              <article className="ig-post" key={i.id}>
                <div className="ig-post-author">
                  <Avatar name={i.sender} round />
                  <strong>{i.sender}</strong>
                  <button
                    aria-label={`帖子详情${i.title}`}
                    onClick={() => p.onItem(i)}
                  >
                    <MoreHorizontal size={19} />
                  </button>
                </div>
                <button className="ig-post-media" onClick={() => p.onItem(i)}>
                  <ItemMedia item={i} />
                </button>
                <div className="ig-post-controls">
                  <button
                    aria-label={`喜欢${i.title}`}
                    onClick={() =>
                      setLikes(
                        likes.includes(i.id)
                          ? likes.filter((x) => x !== i.id)
                          : [...likes, i.id],
                      )
                    }
                  >
                    <Heart
                      size={23}
                      fill={likes.includes(i.id) ? "#ed4956" : "none"}
                      color={likes.includes(i.id) ? "#ed4956" : "currentColor"}
                    />
                  </button>
                  <button
                    aria-label={`评论${i.title}`}
                    onClick={() => p.onItem(i)}
                  >
                    <MessageCircle size={22} />
                  </button>
                  <button
                    aria-label={`查看${i.title}`}
                    onClick={() => p.onItem(i)}
                  >
                    <Send size={21} />
                  </button>
                  <button
                    aria-label={`收藏${i.title}`}
                    onClick={() =>
                      setSaved(
                        saved.includes(i.id)
                          ? saved.filter((x) => x !== i.id)
                          : [...saved, i.id],
                      )
                    }
                  >
                    <Bookmark
                      size={22}
                      fill={saved.includes(i.id) ? "currentColor" : "none"}
                    />
                  </button>
                </div>
                <div className="ig-post-caption">
                  <strong>
                    {i.likes + (likes.includes(i.id) ? 1 : 0)} 次赞
                  </strong>
                  <p>
                    <b>{i.sender}</b> {i.body}
                  </p>
                  <button onClick={() => p.onItem(i)}>
                    查看全部 {i.comments.length} 条评论
                  </button>
                  <time>{i.time}</time>
                </div>
              </article>
            ))}
          </>
        ) : tab === "搜索" ? (
          <>
            <label className="ig-search">
              <Search size={15} />
              <input
                value={query}
                aria-label="搜索Instagram"
                placeholder="搜索"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <div className="ig-explore">
              {shown.map((i) => (
                <button key={i.id} onClick={() => p.onItem(i)}>
                  <ItemMedia item={i} />
                </button>
              ))}
            </div>
          </>
        ) : tab === "Reels" ? (
          <>
            {reels.map((i) => (
              <div className="ig-reel" key={i.id}>
                <ItemMedia item={i} />
                <button onClick={() => p.onItem(i)}>
                  {i.sender} · {i.title}
                </button>
              </div>
            ))}
            {!reels.length && <p className="skin-empty">暂无 Reels</p>}
          </>
        ) : (
          <>
            <div className="ig-profile">
              <Avatar name={posts[0]?.sender ?? "我"} round />
              <div>
                <strong>{posts.length}</strong>
                <small>帖子</small>
              </div>
              <div>
                <strong>0</strong>
                <small>关注者</small>
              </div>
              <div>
                <strong>0</strong>
                <small>正在关注</small>
              </div>
            </div>
            <h3 className="ig-profile-name">{posts[0]?.sender ?? "我"}</h3>
            <div className="ig-profile-tabs">
              <button aria-label="帖子网格" onClick={() => setShowSaved(false)}>
                <Grid size={21} />
              </button>
              <button
                aria-label="已收藏帖子"
                onClick={() => setShowSaved(true)}
              >
                <Bookmark size={21} />
              </button>
              <button
                aria-label="资料内容"
                onClick={() => {
                  const i = p.items.find((i) => i.folder === "个人主页");
                  if (i) p.onItem(i);
                  else if (p.creator) p.onAdd();
                }}
              >
                <AtSign size={21} />
              </button>
            </div>
            <div className="ig-explore">
              {shown.map((i) => (
                <button key={i.id} onClick={() => p.onItem(i)}>
                  <ItemMedia item={i} />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <nav className="ig-bottom">
        {tabs.map((t) => (
          <button
            key={t.label}
            className={tab === t.label ? "selected" : ""}
            aria-label={`Instagram ${t.label}`}
            onClick={() => {
              setTab(t.label);
              setDm(false);
            }}
          >
            <t.icon size={23} />
          </button>
        ))}
      </nav>
    </div>
  );
}