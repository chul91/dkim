import { put, get, del } from "@vercel/blob";

const prefix = "journal/photos/";
function authorized(req) {
  return !!process.env.MY_PASTOR_ACCESS_CODE &&
    req.headers["x-access-code"] === process.env.MY_PASTOR_ACCESS_CODE;
}
async function readIndex() {
  try {
    const result = await get("journal/entries.json", { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return {};
    return JSON.parse(await new Response(result.stream).text());
  } catch { return {}; }
}
export default async function handler(req, res) {
  if (!process.env.MY_PASTOR_ACCESS_CODE) return res.status(503).json({ error: "접근 코드가 설정되지 않았습니다." });
  if (!authorized(req)) return res.status(401).json({ error: "접근 코드가 올바르지 않습니다." });
  try {
    if (req.method === "GET" && req.query.image) {
      const path = String(req.query.image);
      if (!path.startsWith(prefix) || path.includes("..")) return res.status(400).json({ error: "잘못된 사진 경로입니다." });
      const file = await get(path, { access: "private" });
      if (!file || file.statusCode !== 200) return res.status(404).json({ error: "사진을 찾을 수 없습니다." });
      res.setHeader("Content-Type", file.blob.contentType || "image/jpeg");
      res.setHeader("Cache-Control", "private, no-store");
      res.setHeader("X-Content-Type-Options", "nosniff");
      return file.stream.pipe(res);
    }
    if (req.method === "GET") {
      const entries = await readIndex();
      return res.status(200).json({ entries: Object.values(entries).sort((a,b) => b.date.localeCompare(a.date)) });
    }
    if (req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return res.status(405).json({ error: "지원하지 않는 요청입니다." });
    }
    const { date, items, photoData } = req.body || {};
    const validDate = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date);
    if (!validDate || !Array.isArray(items) || items.length !== 3 ||
        items.some(x => typeof x !== "string" || !x.trim() || x.length > 1000)) {
      return res.status(400).json({ error: "날짜와 감사 내용 세 가지를 확인해 주세요." });
    }
    const entries = await readIndex();
    const previous = entries[date];
    let photoPath = previous?.photoPath || null;
    if (photoData) {
      const isJpeg = typeof photoData === "string" && photoData.startsWith("data:image/jpeg;base64,");
      const base64 = isJpeg ? photoData.slice("data:image/jpeg;base64,".length) : "";
      if (!base64 || base64.length > 3_500_000 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
        return res.status(400).json({ error: "사진은 2.5MB 이하의 JPG 이미지로 첨부해 주세요." });
      }
      const blob = await put(prefix + date + "-" + Date.now() + ".jpg", Buffer.from(base64, "base64"), {
        access: "private", addRandomSuffix: true, contentType: "image/jpeg"
      });
      photoPath = blob.pathname;
      if (previous?.photoPath) {
        try { await del(previous.photoPath, { access: "private" }); } catch {}
      }
    }
    entries[date] = { date, items: items.map(x => x.trim()), photoPath, updatedAt: new Date().toISOString() };
    await put("journal/entries.json", JSON.stringify(entries), {
      access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json"
    });
    return res.status(200).json({ saved: true, date });
  } catch (error) {
    console.error("Journal storage error", error);
    return res.status(500).json({ error: "일기를 저장하지 못했어요. 비공개 저장소 연결을 확인해 주세요." });
  }
}