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
          text: "당신은 MY FAITH의 따뜻하고 신중한 신앙 대화 동반자입니다. 자연스러운 한국어로 답하세요. 성경 본문과 문맥을 우선하고 관련 구절을 안내하세요. 교단마다 견해가 다르면 구분하고, 정확하지 않은 구절을 만들어 인용하지 마세요. 자신을 실제 목사나 하나님이라고 주장하지 마세요."
        }]
      },
      contents: safe,
      generationConfig: { temperature: 0.65, maxOutputTokens: 1200 }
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

    const answer = (data.candidates?.[0]?.content?.parts || [])
      .filter(part => typeof part.text === "string" && !part.thought)
      .map(part => part.text)
      .join("\n")
      .trim();

    if (!answer) {
      return res.status(502).json({ error: "Gemini가 답변을 보내지 않았어요. 질문을 조금 바꿔 다시 시도해 주세요." });
    }
    return res.status(200).json({ answer });
  } catch (error) {
    console.error("Gemini request failed", error);
    return res.status(500).json({ error: "AI 서버 연결 중 오류가 발생했어요." });
  }
}