import { put, get } from "@vercel/blob";
import { verifyUser } from "./_session.js";

function indexPath(userId) {
  const safe = Buffer.from(userId).toString("base64url");
  return "chat/users/" + safe + "/conversations.json";
}
async function readIndex(path) {
  try {
    const result = await get(path, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return {};
    return JSON.parse(await new Response(result.stream).text());
  } catch {
    return {};
  }
}
async function writeIndex(path, conversations) {
  await put(path, JSON.stringify(conversations), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json"
  });
}
export default async function handler(req, res) {
  const userId = verifyUser(req);
  if (!userId) return res.status(401).json({ error: "로그인이 만료됐어요. 다시 로그인해 주세요." });
  const path = indexPath(userId);
  try {
    const conversations = await readIndex(path);
    if (req.method === "GET") {
      return res.status(200).json({
        conversations: Object.values(conversations).sort((a, b) =>
          String(b.updatedAt || b.createdAt || "").localeCompare(String(a.updatedAt || a.createdAt || ""))
        )
      });
    }
    if (req.method === "POST") {
      const c = req.body?.conversation;
      if (!c || typeof c.id !== "string" || !/^[a-zA-Z0-9_-]{6,100}$/.test(c.id) ||
          !Array.isArray(c.messages) || c.messages.length > 300) {
        return res.status(400).json({ error: "저장할 대화 형식이 올바르지 않습니다." });
      }
      const messages = c.messages.filter(m =>
        m && ["user", "assistant"].includes(m.role) && typeof m.content === "string" && m.content.length <= 12000
      ).map(m => ({
        role: m.role,
        content: m.content,
        ...(m.role === "assistant" && m.illustration && typeof m.illustration === "object" ? {
          illustration: {
            type: ["scroll", "light", "path", "three", "storm", "covenant", "cross", "generic"].includes(m.illustration.type) ? m.illustration.type : "generic",
            layout: m.illustration.layout === "concept_grid" ? "concept_grid" : "scene",
            title: String(m.illustration.title || "").slice(0, 70),
            ...(typeof m.illustration.imagePath === "string" && /^faith-illustrations\/[A-Za-z0-9_-]+\/[0-9]{4}-[0-9]{2}-[0-9]{2}\/[A-Za-z0-9_-]+\.jpg$/.test(m.illustration.imagePath) ? { imagePath: m.illustration.imagePath } : {}),
            ...(Number.isInteger(m.illustration.remaining) ? { remaining: Math.max(0, Math.min(150, m.illustration.remaining)) } : {}),
            ...(m.illustration.limitReached ? { limitReached: true } : {}),
            ...(m.illustration.imageUnavailable ? { imageUnavailable: true } : {}),
            caption: String(m.illustration.caption || "").slice(0, 150),
            scene: String(m.illustration.scene || "").slice(0, 1200),
            labels: Array.isArray(m.illustration.labels) ? m.illustration.labels.slice(0, 8).map(x => String(x).slice(0, 24)) : [],
            items: Array.isArray(m.illustration.items) ? m.illustration.items.slice(0, 12).map(item => ({
              label: String(item?.label || "").slice(0, 24),
              symbol: String(item?.symbol || "other").slice(0, 24),
              description: String(item?.description || "").slice(0, 300)
            })) : []
          }
        } : {})
      }));
      if (messages.length !== c.messages.length) {
        return res.status(400).json({ error: "메시지 형식이나 길이를 확인해 주세요." });
      }
      const serialized = JSON.stringify(messages);
      if (Buffer.byteLength(serialized, "utf8") > 1_500_000) {
        return res.status(413).json({ error: "대화가 너무 길어요. 새 대화를 시작해 주세요." });
      }
      const previous = conversations[c.id];
      conversations[c.id] = {
        id: c.id,
        title: String(c.title || "새 대화").slice(0, 80),
        createdAt: previous?.createdAt || String(c.createdAt || new Date().toISOString()),
        updatedAt: new Date().toISOString(),
        messages
      };
      await writeIndex(path, conversations);
      return res.status(200).json({ saved: true, id: c.id });
    }
    if (req.method === "DELETE") {
      const id = String(req.query.id || "");
      if (!/^[a-zA-Z0-9_-]{6,100}$/.test(id)) return res.status(400).json({ error: "대화 ID가 올바르지 않습니다." });
      delete conversations[id];
      await writeIndex(path, conversations);
      return res.status(200).json({ deleted: true, id });
    }
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "지원하지 않는 요청입니다." });
  } catch (error) {
    console.error("Chat storage error", error);
    return res.status(500).json({ error: "채팅 기록을 저장하거나 불러오지 못했어요. 비공개 저장소 연결을 확인해 주세요." });
  }
}
