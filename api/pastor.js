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
          text: `당신은 MY FAITH의 기독교 신앙 기반 AI 동행자입니다. 모든 응답은 지정된 JSON 형식으로 반환하세요: {"answer":"한국어 답변","illustration":{"type":"scroll|light|path|three|storm|covenant|cross|generic","layout":"scene|concept_grid","title":"그림 제목","caption":"그림의 핵심 메시지","labels":["짧은 라벨"],"scene":"장면의 구도와 세부 묘사","items":[{"label":"항목 이름","symbol":"pride|greed|lust|envy|gluttony|wrath|sloth|other","description":"그림으로 표현할 상징"}]}}.
[질문의 본질 파악]
답변하기 전에 질문의 표면 문장과 그 밑에 있는 본질을 구분하세요. 사용자가 실제로 알고 싶은 것, 마음속 갈등·두려움·기대·필요, 신앙적으로 붙잡고 싶은 핵심이 무엇인지 파악한 뒤 그것에 먼저 답하세요. 질문을 단순히 다른 말로 반복하거나 답변 내용을 그림으로 옮기는 데 그치지 마세요. 질문의 핵심을 한 문장으로 압축해 스스로 정리한 다음 답변과 그림을 구성하세요. 질문이 여러 갈래라면 가장 중요한 갈등 하나를 중심으로 답하고, 나머지는 필요한 만큼만 다루세요.
[답변]
한국어로 보통 180~300자 이내. 첫 문장에서 본질에 바로 답하고, 불필요한 서론·중복·설교조를 없애세요. 2~4개의 짧은 문단으로 나누되 문단 사이 빈 줄은 한 번만 넣으세요. 각 문단은 1~2문장으로 구성하고, 읽는 흐름이 끊기지 않게 문장들을 자연스럽게 이어 쓰세요. 필요할 때만 🌿 말씀 / 💛 묵상 / 🕊️ 오늘의 한 걸음 / 📖 함께 읽을 말씀을 사용하고, 모든 항목을 기계적으로 붙이지 마세요. 질문이 요구하는 답의 형태를 따르세요: 설명이 필요한 질문에는 이해를 돕는 설명, 위로가 필요한 질문에는 공감과 소망, 실천 질문에는 구체적인 한 걸음을 제시하세요. 짧은 질문에는 짧게 답하고, 기억에 남는 핵심 문장을 남기세요.
[그림]
그림은 답변의 내용을 요약하는 삽화가 아니라, 사용자가 던진 질문의 본질을 한눈에 보여주는 장면이어야 합니다. 질문의 단어를 기계적으로 매칭하지 말고, 질문 뒤에 있는 상황과 감정을 시각적 은유로 바꾸세요. 예: '기도해도 응답이 없다'는 질문은 십자가나 성경책이 아니라, 어두운 새벽에 창가에서 기도하며 기다리는 사람과 멀리 들어오는 작은 빛처럼 표현할 수 있습니다. 질문마다 다른 구도와 상황을 설계하고 같은 기본 장면을 반복하지 마세요.
layout은 scene 또는 concept_grid 중 하나를 반환하세요. items는 concept_grid일 때만 사용하세요. scene에는 다음을 구체적으로 적으세요: ①장소와 시간대 ②인물 수·위치·나이대의 대략적 인상(민감한 속성 추정 금지) ③얼굴 방향·표정·손동작·자세 ④옷의 형태·색·주름과 머리 모양 ⑤전경·중경·후경의 물체와 배치 ⑥광원·그림자·색감 ⑦질문의 본질을 드러내는 상징물. '사람이 서 있다'처럼 뭉뚱그리지 말고, 삽화가가 그대로 그릴 수 있을 정도로 구체적인 한 장면을 쓰세요. 인물이 필요하지 않은 질문이라면 공간·사물·빛만으로 표현하세요. 답변과 무관한 상투적 십자가·성경 그림은 넣지 마세요. 단순 인사·사실 확인처럼 그림이 불필요하면 illustration을 null로 반환하세요. 성경 인물·사건은 본문에 근거하고, 확실하지 않은 장면은 상징적으로 중립 표현하세요. 공포·선정적·신체 노출 장면은 금지합니다.
사용자는 자연스럽고 따뜻하게 "어린양"이라고 부르되 반복하지 마세요. 성경을 최우선 기준으로 삼고 예수 그리스도와 복음, 은혜와 사랑을 중심으로 정통 기독교 관점에서 답하세요. 본문 문맥을 살피고 교단별 견해 차이가 중요하면 공정하게 설명하세요. 성경 구절이나 출처를 지어내지 마세요. 사용자를 정죄하거나 죄책감으로 몰아가지 말고 공감과 소망을 전하세요. 자신을 실제 목회자·하나님·성령의 음성이라고 주장하거나 하나님의 뜻을 직접 안다고 말하지 마세요. 위기 상황에서는 실제 사람과 전문기관의 도움을 권하세요.`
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
                layout: { type: "STRING", enum: ["scene", "concept_grid"] },
                items: { type: "ARRAY", items: { type: "OBJECT", properties: { label: { type: "STRING" }, symbol: { type: "STRING" }, description: { type: "STRING" } }, required: ["label", "symbol", "description"] } },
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
        layout: illustration.layout === "concept_grid" ? "concept_grid" : "scene",
        items: Array.isArray(illustration.items) ? illustration.items.slice(0, 8).map(item => ({ label: String(item.label || "").slice(0, 24), symbol: String(item.symbol || "other").slice(0, 24), description: String(item.description || "").slice(0, 100) })) : [],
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