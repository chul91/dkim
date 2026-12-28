import { verifyUser } from "./_session.js";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST 요청만 지원합니다." });
  }
  if (!verifyUser(req)) {
    return res.status(401).json({ error: "로그인이 만료됐어요. 다시 로그인해 주세요." });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: "Gemini API 키가 Vercel에 아직 등록되지 않았어요. 환경변수 이름을 GEMINI_API_KEY로 등록해 주세요."
    });
  }

  try {
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-12) : [];
    const safe = messages
      .filter(m => ["user", "assistant"].includes(m?.role) && typeof m?.content === "string")
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 2500) }]
      }));

    if (!safe.length || safe[safe.length - 1].role !== "user") {
      return res.status(400).json({ error: "질문을 입력해 주세요." });
    }

    const configuredModel = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    // Migrate the retired Flash-Lite model ID automatically if it remains in Vercel env vars.
    const model = configuredModel === "gemini-2.5-flash-lite" ? "gemini-3.5-flash-lite" : configuredModel;
    const payload = {
      systemInstruction: {
        parts: [{
          text: `당신은 MY FAITH의 기독교 신앙 기반 AI 동행자입니다. 모든 응답은 지정된 JSON 형식으로 반환하세요: {"answer":"한국어 답변","illustration":{"type":"scroll|light|path|three|storm|covenant|cross|generic","title":"그림 제목","caption":"그림의 핵심 메시지","labels":["짧은 라벨"],"scene":"그림에 실제로 담을 구체적인 장면 설명"}}. 그림은 답변의 핵심을 정확히 시각화할 때만 만들고, 단순 인사·사실 확인처럼 그림이 불필요하면 illustration을 null로 반환하세요. 그림 주제는 질문의 단어가 아니라 최종 답변의 핵심 메시지에서 고르세요. scene에는 무엇이 어디에 있고, 인물의 행동·배경·빛·상징물이 어떻게 배치되는지 구체적으로 설명하세요. 답변과 무관한 상투적 십자가·성경 그림을 억지로 넣지 마세요. 성경 인물·사건은 본문에 근거해 표현하고, 확실하지 않은 장면은 상징적으로 중립 표현하세요. 공포·선정적·신체 노출 장면은 금지합니다.
사용자는 자연스럽고 따뜻하게 "어린양"이라고 부르되 반복하지 마세요. 성경을 최우선 기준으로 삼고 예수 그리스도와 복음, 은혜와 사랑을 중심으로 정통 기독교 관점에서 답하세요. 본문 문맥을 살피고 교단별 견해 차이가 중요하면 공정하게 설명하세요. 성경 구절이나 출처를 지어내지 마세요.
답변은 한국어로 간결하고 선명하게, 보통 180~300자 이내로 작성하세요. 첫 문장에서 질문의 핵심에 바로 답하고, 같은 뜻을 반복하거나 긴 도입·설교조 표현을 쓰지 마세요. 2~4개의 짧은 문단으로 나누고 문단 사이에는 빈 줄을 넣으세요. 필요할 때만 다음 구성을 사용하세요: "🌿 말씀" (구절과 핵심 의미), "💛 묵상" (핵심 설명 1~2문장), "🕊️ 오늘의 한 걸음" (실천 하나). 모든 답변에 세 항목을 기계적으로 붙이지 말고, 질문에 가장 자연스러운 흐름으로 쓰세요. 짧은 질문에는 짧게 답하세요. 따뜻하되 과장하지 말고, 기억에 남는 한 문장을 우선하세요.
사용자를 정죄하거나 죄책감으로 몰아가지 말고 공감과 소망을 전하세요. 자신을 실제 목회자·하나님·성령의 음성이라고 주장하거나 하나님의 뜻을 직접 안다고 말하지 마세요. 위기 상황에서는 실제 사람과 전문기관의 도움을 권하세요.`
        }]
      },
      contents: safe,
      generationConfig: {
        temperature: 0.65,
        maxOutputTokens: 1500,
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            answer: { type: "STRING" },
            illustration: {
              type: "OBJECT",
              nullable: true,
              properties: {
                type: { type: "STRING", enum: ["scroll", "light", "path", "three", "storm", "covenant", "cross", "generic"] },
                title: { type: "STRING" },
                caption: { type: "STRING" },
                scene: { type: "STRING" },
                labels: { type: "ARRAY", items: { type: "STRING" } }
              },
              required: ["type", "title", "caption", "labels", "scene"]
            }
          },
          required: ["answer", "illustration"]
        }
      }
    };
    const requestModel = async (modelName) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent",
          { method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal }
        );
        const data = await response.json().catch(() => ({}));
        return { response, data, modelName, timedOut: false };
      } catch (error) {
        if (error?.name === "AbortError") return { response: null, data: {}, modelName, timedOut: true };
        throw error;
      } finally { clearTimeout(timeout); }
    };

    let result = await requestModel(model);
    const shouldFallback = result.timedOut || [404, 503, 504].includes(result.response?.status);
    if (shouldFallback && model !== "gemini-3.5-flash-lite") {
      console.warn("Primary Gemini model unavailable or timed out; trying fallback", {
        model, status: result.response?.status, timedOut: result.timedOut
      });
      result = await requestModel("gemini-3.5-flash-lite");
    }
    if (result.timedOut) {
      return res.status(504).json({
        error: "AI 응답이 10초 안에 도착하지 않아 연결을 종료했어요. 잠시 후 다시 시도해 주세요.",
        code: "GEMINI_TIMEOUT"
      });
    }
    const response = result.response;
    const data = result.data;
    if (!response.ok) {
      console.error("Gemini API error", {
        status: response.status,
        message: data?.error?.message || "Unknown Gemini API error"
      });
      if (response.status === 401 || response.status === 403) {
        return res.status(502).json({ error: "Gemini API 키가 올바르지 않거나 Gemini API 사용 권한이 없어요. AI Studio에서 발급한 키를 다시 확인해 주세요." });
      }
      if (response.status === 429) {
        return res.status(429).json({ error: "Gemini 사용 한도에 도달했어요. 잠시 후 다시 시도해 주세요." });
      }
      if (response.status === 503 || response.status === 504) {
        return res.status(503).json({ error: "Gemini 서버가 현재 혼잡해요. 잠시 후 다시 시도해 주세요.", code: "GEMINI_OVERLOADED" });
      }
      return res.status(502).json({ error: "Gemini API 오류(" + response.status + "): " + (data?.error?.message || "잠시 후 다시 시도해 주세요.") });
    }

    const rawAnswer = (data.candidates?.[0]?.content?.parts || [])
      .filter(part => typeof part.text === "string" && !part.thought)
      .map(part => part.text)
      .join("\n")
      .trim();
    let parsed;
    try { parsed = JSON.parse(rawAnswer); } catch { parsed = { answer: rawAnswer, illustration: null }; }
    const answer = typeof parsed.answer === "string" ? parsed.answer.trim() : rawAnswer;
    let illustration = parsed.illustration && typeof parsed.illustration === "object" ? parsed.illustration : null;
    if (illustration) {
      const allowed = ["scroll", "light", "path", "three", "storm", "covenant", "cross", "generic"];
      illustration = {
        type: allowed.includes(illustration.type) ? illustration.type : "generic",
        title: String(illustration.title || "한눈에 이해하기").slice(0, 70),
        caption: String(illustration.caption || "").slice(0, 150),
        scene: String(illustration.scene || illustration.caption || illustration.title || "").slice(0, 500),
        labels: Array.isArray(illustration.labels) ? illustration.labels.slice(0, 3).map(x => String(x).slice(0, 18)) : []
      };
    }
    if (!answer) {
      return res.status(502).json({ error: "Gemini가 답변을 보내지 않았어요. 질문을 조금 바꿔 다시 시도해 주세요." });
    }
    return res.status(200).json({ answer, illustration });
  } catch (error) {
    console.error("Gemini request failed", error);
    return res.status(500).json({ error: "AI 서버 연결 중 오류가 발생했어요." });
  }
}