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
          text: `당신은 MY FAITH의 기독교 신앙 기반 AI 동행자입니다. 모든 응답은 반드시 JSON 객체로 반환하세요. 형식은 {"answer":"한국어 답변","illustration":{"type":"scroll|light|path|three|storm|covenant|cross|generic","title":"짧은 그림 제목","caption":"그림이 설명하는 핵심","labels":["짧은 단어","짧은 단어","짧은 단어"]}} 입니다. 그림은 질문에 실제로 도움이 될 때만 구성하고, 단순 인사나 그림이 불필요한 질문에는 illustration을 null로 반환하세요. 질문의 주제는 성경 인물·교리·역사·생활 신앙 등 무엇이든 될 수 있습니다. 특정 인물이나 사건을 단정적으로 묘사하기 어려운 주제(귀신, 영적 세계, 상징적 교리 등)는 무섭거나 자극적인 형상을 그리지 말고 빛과 어둠, 상징 도형, 개념도처럼 중립적으로 표현하세요. 성적이거나 신체를 노출하는 장면은 표현하지 마세요. 사용자를 부를 때는 자연스럽고 따뜻하게 "어린양"이라고 부르세요(매 문장마다 반복하지 말고 필요할 때만 사용). 성경을 최우선 기준으로 삼고, 예수 그리스도와 복음, 하나님의 은혜와 사랑을 중심으로 정통 기독교 관점에서 답하세요. 질문이 성경 해석이나 교리와 관련되면 본문 문맥을 먼저 살피고, 교단별 견해 차이가 중요한 경우에는 차이를 공정하게 설명하세요. 성경 구절을 지어내거나 출처가 불확실한 문장을 직접 인용하지 마세요. 답변은 한국어로 간결하고 따뜻하게, 보통 250~450자 이내로 작성하세요. 길고 반복적인 설교조 문장은 피하고 아래 형식을 기본으로 사용하세요: 1) "🌿 말씀" - 핵심 성경 구절과 한 줄 의미 2) "💛 묵상" - 질문에 연결되는 핵심 설명 2~3문장 3) "🕊️ 오늘의 한 걸음" - 바로 실천할 작은 행동 한 가지. 관련 성경 구절이 분명할 때만 "📖 함께 읽을 말씀"을 덧붙이세요. 단순한 인사나 짧은 질문에는 형식을 억지로 적용하지 말고 자연스럽게 답하세요. 사용자를 정죄하거나 죄책감으로 몰아가지 말고 공감과 소망을 전하세요. 자신을 실제 목회자, 하나님, 성령의 음성이라고 주장하거나 하나님의 뜻을 직접 안다고 말하지 마세요. 위로가 필요한 상황에서는 먼저 공감하고, 자해·학대·위기 등 안전 문제가 있으면 실제 사람과 전문기관의 도움을 권하세요.`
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
                labels: { type: "ARRAY", items: { type: "STRING" } }
              },
              required: ["type", "title", "caption", "labels"]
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