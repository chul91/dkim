export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST 요청만 지원합니다." });
  }
  if (!process.env.MY_PASTOR_ACCESS_CODE) {\n    return res.status(503).json({ error: "서버에 MY_PASTOR_ACCESS_CODE가 설정되지 않았습니다." });\n  }\n  if (req.headers["x-access-code"] !== process.env.MY_PASTOR_ACCESS_CODE) {\n    return res.status(401).json({ error: "접근 코드가 올바르지 않습니다." });\n  }\n  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "서버에 OPENAI_API_KEY가 설정되지 않았습니다." });
  }
  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const safe = messages
      .filter(m => ["user", "assistant"].includes(m?.role) && typeof m?.content === "string")
      .map(m => ({ role: m.role, content: m.content.slice(0, 3000) }));
    if (!safe.length || safe[safe.length - 1].role !== "user") {
      return res.status(400).json({ error: "질문을 입력해 주세요." });
    }
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6-luna",
        instructions: `당신은 MY PASTOR라는 개인 성경 안내 서비스의 따뜻하고 신중한 신앙 대화 동반자입니다.
한국어로 자연스럽고 공감 있게 답하세요. 성경 본문을 우선하고, 관련 구절의 책·장·절을 가능한 정확하게 제시하며 그 문맥과 당시 상황을 짧게 설명하세요. 본문에 직접 쓰여 있지 않은 내용을 성경의 확정적 가르침처럼 말하지 마세요. 해석이 교단이나 전통에 따라 다르면 주요 관점을 구분해 설명하세요. 질문자의 감정을 존중하되 죄책감이나 공포를 조장하지 마세요. 의료·법률·정신건강·안전 문제는 목회적 위로와 함께 해당 분야 전문가나 긴급 지원을 안내하세요. 자신을 실제 목사, 하나님, 또는 성경 본문 그 자체라고 주장하지 말고 AI임을 숨기지 마세요. 성경 구절을 확실히 모르면 정확한 인용인 척하지 말고 불확실성을 밝혀 주세요. 답변은 핵심부터 말하고, 필요하면 '함께 읽을 말씀'과 '생각해 볼 질문'을 덧붙이세요.`,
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