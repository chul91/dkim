export default async function handler(req, res) {
  if (!process.env.MY_PASTOR_ACCESS_CODE || req.headers["x-access-code"] !== process.env.MY_PASTOR_ACCESS_CODE) {
    return res.status(401).json({ error: "접근 코드가 올바르지 않습니다." });
  }
  if (!process.env.DAILYGOD_API_KEY) return res.status(503).json({ error: "성경 본문 API 키가 아직 연결되지 않았습니다." });
  const action = req.query.action;
  let path;
  if (action === "books") path = "/daily/books";
  else {
    const book = String(req.query.book || "");
    const chapter = Number(req.query.chapter);
    if (!/^[A-Z0-9]{3}$/.test(book) || !Number.isInteger(chapter) || chapter < 1 || chapter > 150) {
      return res.status(400).json({ error: "성경 책과 장을 확인해 주세요." });
    }
    path = "/daily/" + book + "/" + chapter;
  }
  try {
    const response = await fetch("https://dailygod.org/v1" + path, { headers: { "X-API-Key": process.env.DAILYGOD_API_KEY } });
    const data = await response.json();
    if (!response.ok) return res.status(response.status === 401 ? 503 : response.status).json({ error: "성경 본문을 가져오지 못했습니다. API 키와 사용량을 확인해 주세요." });
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.status(200).json(data);
  } catch (error) {
    console.error("Bible API error", error);
    return res.status(502).json({ error: "성경 서비스에 연결하지 못했습니다." });
  }
}