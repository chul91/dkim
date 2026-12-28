import { signUser } from "./_session.js";
export default async function handler(req, res) {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "POST 요청만 지원합니다." }); }
  const userId = String(req.body?.userId || "").trim().toLowerCase();
  if (!/^[a-z0-9_-]{3,24}$/.test(userId)) return res.status(400).json({ error: "아이디는 영문 소문자, 숫자, _ 또는 -로 3~24자 입력해 주세요." });
  const devBypass = process.env.DEV_BYPASS_AUTH === "true";
  if (!devBypass) {
    const allowed = String(process.env.ALLOWED_USER_IDS || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
    if (!allowed.length) return res.status(503).json({ error: "관리자가 등록된 아이디 목록(ALLOWED_USER_IDS)을 설정해야 합니다." });
    if (!allowed.includes(userId)) return res.status(403).json({ error: "등록되지 않은 아이디예요. 관리자에게 아이디 등록을 요청해 주세요." });
  }
  if (!process.env.AUTH_SECRET && !process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: "로그인 보안 설정이 준비되지 않았어요." });
  return res.status(200).json({ token: signUser(userId), userId });
}