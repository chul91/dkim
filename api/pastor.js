export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST 요청만 지원합니다." });
  }
  if (!process.env.MY_PASTOR_ACCESS_CODE) {
    return res.status(503).json({ error: "서버에 MY_PASTOR_ACCESS_CODE가 설정되지 않았습니다." });
  }
  if (req.headers["x-access-code"] !== process.env.MY_PASTOR_ACCESS_CODE) {
    return res.status(401).json({ error: "접근 코드가 올바르지 않습니다." });
  }
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "서버에 OPENAI_API_KEY가 설정되지 않았습니다." });
  }
  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const safe = messages.filter(m => ["user", "assistant"].includes(m?.role) && typeof m?.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, 3000) }));
    if (!safe.length || safe[safe.length - 1].role !== "user") return res.status(400).json({ error: "질문을 입력해 주세요." });
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6-luna",
        instructions: `당신은 MY FAITH의 따뜻하고 신중한 신앙 대화 동반자입니다. 한국어로 자연스럽게 답하세요. 성경 본문을 우선하고 관련 구절의 책·장·절과 문맥을 설명하세요. 본문에 직접 쓰여 있지 않은 내용을 확정적 가르침처럼 말하지 마세요. 교단마다 견해가 다르면 구분하세요. 죄책감이나 공포를 조장하지 말고, 자신을 실제 목사나 하나님이라고 주장하지 마세요. AI임을 숨기지 마세요. 성경 구절이 불확실하면 정확한 인용인 척하지 마세요.`,
        input: safe
      })
    });
    const data = await response.json();
    if (!response.ok) {
      console.error("OpenAI API error", data);
      return res.status(502).json({ error: "AI 응답 생성에 실패했습니다. API 설정과 사용량을 확인해 주세요." });
    }
    const answer = data.output_text || (data.output || []).flatMap(x => x.content || []).filter(x => x.type === "output_text").map(x => x.text).join("\n");
    return res.status(200).json({ answer: answer || "답변을 생성하지 못했어요. 다시 질문해 주세요." });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: "서버 오류가 발생했습니다." });
  }
}