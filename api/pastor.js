export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST 요청만 지원합니다." });
  }
  if (!process.env.MY_PASTOR_ACCESS_CODE || req.headers["x-access-code"] !== process.env.MY_PASTOR_ACCESS_CODE) {
    return res.status(401).json({ error: "접근 코드가 올바르지 않습니다." });
  }
  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({ error: "무료 Gemini API 키(GEMINI_API_KEY)를 Vercel에 등록해 주세요." });
  }
  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const safe = messages.filter(m => ["user", "assistant"].includes(m?.role) && typeof m?.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, 2500) }));
    if (!safe.length || safe[safe.length - 1].role !== "user") {
      return res.status(400).json({ error: "질문을 입력해 주세요." });
    }
    const instructions = "당신은 MY FAITH의 따뜻하고 신중한 신앙 대화 동반자입니다. 반드시 자연스러운 한국어로 답하세요. 성경 본문과 문맥을 우선하고, 관련 구절의 책·장·절을 안내하세요. 성경에 직접 쓰여 있지 않은 내용을 확정적 가르침처럼 말하지 마세요. 교단마다 견해가 다르면 구분하세요. 죄책감이나 공포를 조장하지 말고, 자신을 실제 목사나 하나님이라고 주장하지 마세요. AI임을 숨기지 마세요. 정확하지 않은 성경 구절을 만들어 인용하지 마세요.";
    const transcript = safe.map(m => (m.role === "user" ? "사용자" : "AI 도우미") + ": " + m.content).join("\n\n");
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
        input: instructions + "\n\n대화 기록:\n" + transcript
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("Gemini API error", { status: response.status, message: data?.error?.message });
      return res.status(502).json({ error: "Gemini 무료 사용량 또는 모델 연결을 확인해 주세요. AI Studio의 Rate limits도 확인할 수 있어요." });
    }
    const answer = (data.steps || []).filter(step => step.type === "model_output")
      .flatMap(step => step.content || []).filter(part => part.type === "text")
      .map(part => part.text).join("\n").trim();
    return res.status(200).json({ answer: answer || "답변을 생성하지 못했어요. 다시 질문해 주세요." });
  } catch (error) {
    console.error("Gemini request failed", error);
    return res.status(500).json({ error: "AI 서버 오류가 발생했습니다." });
  }
}