export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "GET 요청만 지원합니다." });
  }
  const translation = "kor_old";
  const base = "https://bible.helloao.org/api/" + translation;
  try {
    if (req.query.action === "books") {
      const response = await fetch(base + "/books.json");
      if (!response.ok) throw new Error("성경 목록을 불러오지 못했습니다.");
      const data = await response.json();
      const books = (data.books || []).map(book => ({
        osis: book.id,
        name: book.name,
        chapters: book.numberOfChapters || book.chapters?.length || 1
      }));
      res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
      return res.status(200).json({ books, attribution: "한국어 성경 1910 (kor_old)" });
    }
    const book = String(req.query.book || "");
    const chapter = Number(req.query.chapter);
    if (!/^[A-Z0-9]{3}$/.test(book) || !Number.isInteger(chapter) || chapter < 1 || chapter > 150) {
      return res.status(400).json({ error: "성경 책과 장을 확인해 주세요." });
    }
    const response = await fetch(base + "/" + book + "/" + chapter + ".simple.json");
    if (!response.ok) return res.status(response.status === 404 ? 404 : 502).json({ error: "성경 본문을 불러오지 못했습니다." });
    const data = await response.json();
    const content = data.chapter?.content || [];
    const verses = content.filter(item => item.type === "verse").map(item => ({
      verse: item.number,
      text: item.text || ""
    }));
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).json({
      verses,
      attribution: data.translation?.name || "한국어 성경 1910 (kor_old)"
    });
  } catch (error) {
    console.error("Bible API error", error);
    return res.status(502).json({ error: "무료 성경 서비스에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요." });
  }
}