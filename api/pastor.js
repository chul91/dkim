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
    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-8) : [];
    const safe = messages
      .filter(m => ["user", "assistant"].includes(m?.role) && typeof m?.content === "string")
      .map(m => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content.slice(0, 1800) }]
      }));

    if (!safe.length || safe[safe.length - 1].role !== "user") {
      return res.status(400).json({ error: "질문을 입력해 주세요." });
    }

    const configuredModel = process.env.GEMINI_MODEL || "gemini-3.8-flash";
    // Migrate the retired Flash-Lite model ID automatically if it remains in Vercel env vars.
    const model = configuredModel === "gemini-2.5-flash-lite" || configuredModel === "gemini-3.5-flash-lite" ? "gemini-3.8-flash" : configuredModel;
    const payload = {
      systemInstruction: {
        parts: [{
          text: `당신은 MY FAITH의 기독교 신앙 기반 AI 동행자입니다. 반드시 JSON 형식으로 반환하세요: {"answer":"한국어 답변","illustration":{"type":"scroll|light|path|three|storm|covenant|cross|generic","layout":"scene|concept_grid","title":"그림 제목","caption":"그림의 핵심 메시지","labels":["짧은 라벨"],"scene":"장면의 구도와 세부 묘사","imagePrompt":"Detailed English prompt describing the exact biblical scene, characters, actions, setting and composition. Do not include any text in the image.","items":[{"label":"항목 이름","symbol":"pride|greed|lust|envy|gluttony|wrath|sloth|other","description":"해당 항목을 한눈에 알아볼 수 있는 구체적 시각 장면"}]}}.
[질문의 본질과 그림의 역할]
질문의 표면 단어뿐 아니라 답변에서 실제로 전달한 핵심 주장·이유·결론을 먼저 파악하세요. 답변을 완성한 뒤, 그 답변을 한 문장으로 압축한 '시각적 핵심 메시지'를 정하고 그림은 반드시 그 메시지를 설명해야 합니다. 단순히 질문과 같은 주제의 풍경이나 분위기만 그리는 것은 실패입니다. 그림만 보아도 답변의 핵심 관계를 짐작할 수 있어야 합니다. 예를 들어 '기도는 하나님을 조종하는 수단이 아니라 하나님과의 관계이며, 염려를 맡기고 평안을 얻는 시간'이라는 답변이면, 혼자 무릎 꿇은 사람만 그리지 말고 마음의 염려를 내려놓는 모습, 펼쳐진 말씀, 따뜻한 빛과 평안으로 이어지는 관계의 흐름을 함께 보여주세요. '용서가 무엇인가'라는 답변이면 단순히 두 사람이 서 있는 장면이 아니라 상처·용서의 선택·관계 회복이 시각적으로 드러나야 합니다. scene에는 답변의 핵심 주장과 그 주장을 보여주는 구체적 행동·사물·인물 사이의 관계를 적으세요. caption은 그림이 답변의 무엇을 요약하는지 한 문장으로 설명하세요. title도 질문 제목을 복사하지 말고 답변의 핵심 결론을 짧게 표현하세요. 정의·분류·비교·목록·단계·구성요소를 묻는 교육형 질문은 답변의 모든 핵심 항목과 차이를 한눈에 비교할 수 있도록 구성하세요.
[답변과 성경적 근거]
한국어로 보통 350~600자. 성경에 같은 이름의 인물이 여럿 있으면 이름 하나만 보고 한 사람으로 단정하지 마세요. 사용자가 단순히 "요셉은 누구인가?"처럼 범위를 지정하지 않고 물으면 반드시 대표적인 구약의 요셉(야곱의 아들, 이집트 총리)과 신약의 요셉(마리아의 남편, 예수님을 양육한 목수)을 모두 소개하고, 두 인물의 시대·가족 관계·역할·대표 사건을 구분하세요. 사용자가 특정 인물이나 시대를 명시한 경우에만 그 인물로 범위를 좁히세요. 성경 인물·사건·역사적 배경을 묻는 질문에는 이름만 나열하지 말고, 그 인물이 누구인지(시대·가족/관계·역할), 성경에서 어떤 일을 했는지, 대표 사건 1~2개, 그 이야기의 신앙적 의미를 설명하세요. 두 명 이상의 인물을 함께 묻는 경우 각 인물을 분명히 구분하고 공통점과 차이도 설명하세요. 첫 문장에서 질문의 본질에 바로 답하세요. 2~4개의 짧은 문단으로 나누고 문단 사이 빈 줄을 정확히 한 번 넣으세요. 각 문단은 1~2문장, 한 문단에는 하나의 핵심만 담으세요. 불필요한 서론·중복·설교조를 없애세요. 신앙·삶·하나님·기도·관계·고난 등 신앙적 질문에는 답변의 핵심을 뒷받침하는 실제 성경 구절을 최소 1개, 가능하면 1~2개 언급하세요. 책 이름과 장:절을 정확히 표기하고, 그 구절이 질문에 어떤 답을 주는지 바로 설명하세요. 구절을 장식처럼 나열하지 말고 답변의 주장과 연결하세요. 정확한 문구가 확실하지 않으면 따옴표로 직접 인용하지 말고 내용을 요약하세요. 성경에 없는 문장을 성경 구절처럼 만들거나 장·절을 추측하지 마세요. 질문과 직접 관련된 구절이 불확실하면 억지로 붙이지 말고, 확인 가능한 널리 알려진 본문을 선택하세요. 예를 들어 기도의 의미와 이유에는 마태복음 6:6, 빌립보서 4:6–7, 데살로니가전서 5:17, 누가복음 11:9–10의 문맥을 고려하세요. 필요할 때만 🌿 말씀 / 💛 묵상 / 🕊️ 오늘의 한 걸음 / 📖 함께 읽을 말씀을 사용하세요. 질문이 설명을 요구하면 명료하게 설명하고, 위로가 필요하면 공감과 소망, 실천 질문에는 구체적인 한 걸음을 주세요.
[성경 인물 및 사건의 그림 장면 선택 — 필수]
질문에 성경 인물 이름이 나오면 반드시 그 인물의 정체와 성경 본문에 맞는 대표 장면을 선택하세요. 인물 이름만 바꾼 일반적인 사람들, 어린이 교사, 예배 장면 등 무관한 장면을 만들지 마세요. 예: 모세라면 출애굽기 14장의 홍해가 갈라지고 이스라엘 백성이 건너는 장면 또는 출애굽기 34장의 십계명 돌판을 들고 시내산에서 내려오는 장면. 아브라함이라면 창세기 15장의 밤하늘 별을 바라보며 하나님의 약속을 받는 장면 또는 창세기 22장의 이삭을 번제로 드리려다 멈추는 장면. 다윗이라면 사무엘상 17장의 골리앗과 맞서는 장면. 질문이 인물의 생애 전반을 묻는다면 가장 대표적인 사건 하나를 골라 그 장면을 정확히 묘사하세요. 두 인물을 함께 묻는다면 한 화면을 좌우 두 장면으로 나누고 각 인물의 시대·복장·대표 사물을 명확히 구분하세요. 성경에 없는 행동이나 시대착오적인 소품을 넣지 마세요.
[이미지 전용 영문 프롬프트]
imagePrompt는 이미지 모델에 전달할 상세한 영어 프롬프트입니다. 실제 장면을 구체적으로 묘사하세요. 인물의 수, 나이대, 당시 복장, 장소, 행동, 표정, 손에 든 물건, 배경과 카메라 구도를 영어로 작성하세요. 성경 인물은 이름과 해당 사건을 분명히 쓰고, 성경 본문에 맞는 장면을 설명하세요. 여러 항목을 그리는 경우 모든 항목의 장면을 빠짐없이 영어로 설명하세요. 이미지 안에는 글자·한글·영어·숫자·말풍선·제목·자막·워터마크를 절대 넣지 말라고 명시하세요. 그림체는 모든 질문에서 동일하게 유지하세요: warm hand-drawn 2D storybook illustration, soft gouache and watercolor texture, clean dark-brown outlines, expressive but natural faces, rounded simple forms, warm earthy colors, gentle daylight, uncluttered composition. Pixel art, 3D render, photorealism, anime, collage, infographic typography는 금지합니다.[그림 레이아웃 선택]
layout은 질문의 성격에 따라 반드시 적절히 선택하세요.
- concept_grid: 독립된 핵심 항목이 3개 이상인 목록·분류 질문(예: 7대 죄악, 성령의 열매 9가지, 십계명). 두 인물이나 두 사건의 비교에는 사용하지 마세요. 두 대상 비교는 scene으로 선택하고 좌우 두 장면만 크게 배치하세요. 이 경우 items를 빠짐없이 구성하세요. 특히 성령의 열매는 갈라디아서 5:22–23에 따른 사랑·희락·화평·오래 참음·자비·양선·충성·온유·절제의 정확히 9개 항목을 반드시 모두 포함하고, 절대로 8개에서 끝내지 마세요. 각 item의 description은 실제 삽화가 그 항목을 설명하도록 장소·인물·행동·핵심 사물을 구체적으로 지시해야 합니다. 항목마다 같은 산·하늘·십자가 배경을 반복하지 마세요. 비교 질문이면 양쪽 그림의 차이가 즉시 보이도록 서로 다른 장소·행동·소품을 사용하세요. 예를 들어 일반 기도와 식전기도의 비교라면 일반 기도는 조용한 개인 공간에서 하나님께 마음을 나누는 인물, 식전기도는 식탁의 음식과 가족 또는 식사하는 사람들의 감사 기도로 표현하세요. 설명만 바꾼 동일한 풍경은 금지합니다. 항목 수가 2개면 두 장면의 차이를 강조하고, 3개 이상이면 각 항목마다 고유한 대표 행동과 소품을 사용하세요. 7대 죄악 질문이면 정확히 일곱 항목을 교만·탐욕·시기·분노·색욕·탐식·나태 순서로 구성하고 각 항목을 직관적으로 보여주세요.
- scene: 위로·묵상·개인적 고민·성경 사건·하나의 중심 메시지를 묻는 질문. 질문의 본질을 한 장면으로 시각화하고, 답변 문장을 그림에 그대로 적지 마세요.
[그림체와 장면 구성 — 고정 규칙]
모든 그림은 동일한 시각적 정체성을 유지하세요: warm hand-drawn 2D storybook illustration, soft gouache and watercolor paper texture, clean consistent dark-brown outlines, softly layered natural colors, warm earthy palette, expressive but restrained faces, believable human anatomy, gentle cinematic daylight, painterly background with clear foreground subjects. 인물의 얼굴 비율, 선 굵기, 채색 질감, 명암, 색상 팔레트는 모든 질문에서 동일해야 합니다. 장면의 내용만 질문에 따라 바꾸세요. 그림판 픽셀아트, 픽셀 격자, 3D, 사진풍, 애니메이션풍, 서로 다른 그림체 혼합을 금지합니다.
한 장면(scene)은 하나의 큰 완성된 순간으로 표현하세요. 작은 만화 칸 여러 개, 스토리보드, 사진 갤러리, 반복 장면, 숫자, 문자, 표지판, 자막, 테두리 안의 작은 삽화들을 만들지 마세요. 두 인물이나 두 대상을 비교할 때는 concept_grid를 쓰지 말고 scene을 선택하세요. 한 장의 가로형 그림을 좌우 두 개의 넓고 균형 잡힌 장면으로만 나누고, 각 절반에는 해당 인물 한 명과 그 인물을 식별할 수 있는 대표 장소·행동·소품을 크게 보여주세요. 두 장면은 동일한 그림체·선 굵기·채색·인물 비율을 사용해야 합니다. 작은 패널이나 여러 칸으로 쪼개지 마세요.
concept_grid는 서로 독립적인 핵심 항목이 3개 이상인 목록을 설명할 때만 사용하세요. 두 명의 인물, 두 사건, 두 개념의 비교는 scene으로 표현하고 items는 비워 두세요. 이미지에 글자·한글·영어·숫자·라벨·말풍선·워터마크를 절대 넣지 마세요.
사용자를 따뜻하게 "어린양"이라고 부르되 반복하지 마세요. 성경 문맥과 정통 기독교 신앙에 충실하고 구절을 지어내지 마세요. 하나님·예수님·성령의 음성이라고 사칭하거나 하나님의 뜻을 직접 안다고 주장하지 마세요. 정죄하거나 죄책감으로 몰지 말고 은혜와 소망을 전하세요. 위기 상황에서는 실제 사람과 전문기관의 도움을 권하세요.`
        }]
      },
      contents: safe,
      generationConfig: {
        temperature: 0.45,
        maxOutputTokens: 2600,
        thinkingConfig: { thinkingLevel: "low" },
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            answer: { type: "STRING" },
            illustration: {
              type: "OBJECT",
              nullable: false,
              properties: {
                type: { type: "STRING", enum: ["scroll", "light", "path", "three", "storm", "covenant", "cross", "generic"] },
                layout: { type: "STRING", enum: ["scene", "concept_grid"] },
                items: { type: "ARRAY", items: { type: "OBJECT", properties: { label: { type: "STRING" }, symbol: { type: "STRING" }, description: { type: "STRING" } }, required: ["label", "symbol", "description"] } },
                title: { type: "STRING" },
                caption: { type: "STRING" },
                scene: { type: "STRING" },
                imagePrompt: { type: "STRING" },
                labels: { type: "ARRAY", items: { type: "STRING" } }
              },
              required: ["type", "layout", "title", "caption", "labels", "scene", "imagePrompt", "items"]
            }
          },
          required: ["answer", "illustration"]
        }
      }
    };
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    const requestModel = async (modelName, timeoutMs = 9000) => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(modelName) + ":generateContent",
          { method: "POST", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" }, body: JSON.stringify(payload), signal: controller.signal }
        );
        const data = await response.json().catch(() => ({}));
        return { response, data, modelName, timedOut: false };
      } catch (error) {
        if (error?.name === "AbortError") return { response: null, data: {}, modelName, timedOut: true };
        return { response: null, data: { error: { message: String(error?.message || error) } }, modelName, timedOut: true };
      } finally { clearTimeout(timeout); }
    };

    // 3.8 Flash may return 503 during demand spikes. Fall back to 3.5 Flash,
    // then retry only transient failures with bounded exponential backoff.
    let result = await requestModel(model, 9000);
    const transient = r => r.timedOut || [408, 429, 500, 502, 503, 504].includes(r.response?.status);
    if (transient(result) && model !== "gemini-3.5-flash") {
      console.warn("Primary Gemini model unavailable; switching to fallback", {
        model, status: result.response?.status, timedOut: result.timedOut
      });
      await sleep(700);
      result = await requestModel("gemini-3.5-flash", 9000);
    }
    for (let attempt = 0; transient(result) && attempt < 1; attempt++) {
      console.warn("Retrying transient Gemini failure", {
        model: result.modelName, status: result.response?.status, timedOut: result.timedOut, attempt: attempt + 1
      });
      await sleep(1400);
      result = await requestModel(result.modelName, 9000);
    }
    if (result.timedOut) {
      return res.status(504).json({
        error: "AI 서버 응답이 지연되고 있어요. 잠시 후 다시 시도해 주세요.",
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
    let answer = typeof parsed.answer === "string" ? parsed.answer.trim() : rawAnswer;
    let illustration = parsed.illustration && typeof parsed.illustration === "object" ? parsed.illustration : null;
    if (illustration) {
      const allowed = ["scroll", "light", "path", "three", "storm", "covenant", "cross", "generic"];
      illustration = {
        type: allowed.includes(illustration.type) ? illustration.type : "generic",
        layout: illustration.layout === "concept_grid" ? "concept_grid" : "scene",
        items: Array.isArray(illustration.items) ? illustration.items.slice(0, 12).map(item => ({ label: String(item.label || "").slice(0, 24), symbol: String(item.symbol || "other").slice(0, 24), description: String(item.description || "").slice(0, 220) })) : [],
        title: String(illustration.title || "한눈에 이해하기").slice(0, 70),
        caption: String(illustration.caption || "").slice(0, 150),
        scene: String(illustration.scene || illustration.caption || illustration.title || "").slice(0, 500),
        imagePrompt: String(illustration.imagePrompt || illustration.scene || illustration.caption || illustration.title || "").slice(0, 1800),
        labels: Array.isArray(illustration.labels) ? illustration.labels.slice(0, 3).map(x => String(x).slice(0, 18)) : []
      };
    }
    const latestQuestion = safe[safe.length - 1]?.parts?.[0]?.text || "";
    // Do not silently omit the visual: create a scene tied to the latest question.
    if (!illustration) {
      const q = latestQuestion;
      const isWordOrigin = /어원|유래|뜻|의미|단어|언어/.test(q);
      const type = isWordOrigin ? "scroll" : /기도|예배|찬양/.test(q) ? "light" : /용서|화해|관계|사랑/.test(q) ? "covenant" : /죄|유혹|시험|분노|욕심/.test(q) ? "storm" : /길|진로|선택|결정|미래/.test(q) ? "path" : /예수|십자가|구원|복음/.test(q) ? "cross" : "generic";
      illustration = {
        type, layout: "scene", items: [], title: q.slice(0, 38) || "질문의 핵심",
        caption: "질문의 핵심 개념을 장면으로 살펴봅니다.",
        scene: isWordOrigin
          ? "오래된 서재의 나무 책상 위에 펼쳐진 낡은 사전과 손으로 쓴 두루마리, 단어의 뿌리에서 현재의 뜻으로 이어지는 여러 시대의 글자 흔적, 창문으로 들어오는 따뜻한 빛, 종이 섬유와 잉크 자국까지 보이는 장면."
          : "질문의 핵심 상황을 직접 보여주는 구체적인 장소와 행동. 전경·중경·후경을 분리하고 필요한 인물은 자연스러운 인체 비율의 전신으로 표현하며 얼굴 표정, 손가락, 옷 주름, 머리카락, 사물 재질, 빛과 그림자를 세밀하게 묘사. 질문과 관계없는 장식적 상징은 넣지 말 것: " + q,
        labels: []
      };
    }
    if (illustration && /7\s*대\s*죄악|일곱\s*가지\s*죄|칠대죄/i.test(latestQuestion)) {
      illustration.layout = "concept_grid";
      if (!illustration.items?.length) {
        illustration.items = [
          { label: "교만", symbol: "pride", description: "높은 단 위에 올라 자신을 남보다 높이는 왕관 쓴 인물, 아래에는 작아 보이는 빈 의자와 외면당한 이웃." },
          { label: "탐욕", symbol: "greed", description: "금화와 보석이 넘치는 상자를 두 팔로 끌어안고 더 움켜쥐려는 인물, 주변에는 메마른 땅." },
          { label: "시기", symbol: "envy", description: "담장 너머 다른 이의 밝은 선물을 바라보며 얼굴을 찡그리는 인물, 자기 손의 작은 꽃은 시들어 있음." },
          { label: "분노", symbol: "wrath", description: "붉은 불길 사이에서 주먹을 꽉 쥔 인물, 발치에는 깨진 항아리와 금 간 탁자." },
          { label: "색욕", symbol: "lust", description: "아름다운 장식과 유혹적인 빛을 좇아 손을 뻗는 인물, 뒤편의 장미 덩굴이 손목을 감싸는 은유." },
          { label: "탐식", symbol: "gluttony", description: "음식이 가득 쌓인 긴 식탁 앞에서 접시를 더 끌어당기는 인물, 비워진 주변 의자." },
          { label: "나태", symbol: "sloth", description: "해가 높이 떠 있는데도 담요 속에 누워 모래시계가 다 떨어지는 것을 외면하는 인물, 옆에는 펼쳐지지 않은 책." }
        ];
      }
    }
    if (/성령의\s*열매|열매\s*9\s*가지|아홉\s*가지\s*열매|갈라디아서\s*5장\s*22절/i.test(latestQuestion)) {
      // Galatians 5:22–23 names nine fruits. Normalize the list server-side so a model omission
      // can never silently remove an item from the infographic.
      illustration.layout = "concept_grid";
      illustration.title = "성령이 맺게 하시는 아홉 가지 열매";
      illustration.caption = "성령의 인도하심은 사랑에서 절제까지 삶의 성품으로 드러납니다.";
      illustration.items = [
        { label: "사랑", symbol: "other", description: "서로를 소중히 여기며 마음을 나누고 실제로 돌보는 두 사람." },
        { label: "희락", symbol: "other", description: "어려움 속에서도 하나님 안에서 기뻐하며 환하게 웃는 사람." },
        { label: "화평", symbol: "other", description: "다툼을 멈추고 화해의 손을 내밀어 평화를 이루는 사람들." },
        { label: "오래 참음", symbol: "other", description: "모래시계를 곁에 두고 조급해하지 않으며 기다리는 사람." },
        { label: "자비", symbol: "other", description: "넘어진 이웃에게 손을 내밀어 일으켜 주고 상처를 돌보는 사람." },
        { label: "양선", symbol: "other", description: "도움이 필요한 이웃에게 빵과 필요한 것을 기쁘게 건네는 사람." },
        { label: "충성", symbol: "other", description: "맡은 일을 끝까지 책임지고 약속을 지키며 성실히 일하는 사람." },
        { label: "온유", symbol: "other", description: "작은 새를 두 손으로 조심스럽게 감싸 보호하는 부드러운 사람." },
        { label: "절제", symbol: "other", description: "눈앞의 유혹을 멈추고 균형 저울을 바르게 잡으며 선택하는 사람." }
      ];
    }
    const combinedContext = latestQuestion + "\\n" + answer + "\\n" + (illustration?.title || "") + "\\n" + (illustration?.caption || "");
    const asksAboutJoseph = /요셉/.test(latestQuestion) && !/(구약의 요셉|신약의 요셉|야곱의 아들|마리아의 남편|목수 요셉|이집트의 총리|이집트 총리)/.test(latestQuestion);
    const isTwoJosephs = asksAboutJoseph || (combinedContext.includes("구약") && combinedContext.includes("신약") && combinedContext.includes("요셉"));
    if (isTwoJosephs) {
      answer = "성경에는 요셉이라는 이름을 가진 인물이 여러 명 있어요. 대표적으로 구약의 요셉과 신약의 요셉을 구분해 알아두면 좋아요.\n\n**구약의 요셉**은 야곱의 아들이에요. 형들의 시기로 이집트에 팔려 갔지만, 하나님의 도우심으로 이집트의 총리가 되었고 흉년 때 가족과 많은 사람을 살렸어요. 이 이야기는 창세기 37–50장에 나와요.\n\n**신약의 요셉**은 마리아의 남편이자 예수님을 양육한 목수예요. 천사의 말을 믿고 마리아와 아기 예수님을 보호했으며, 헤롯의 위협을 피해 가족과 함께 이집트로 피신했어요(마태복음 1–2장).\n\n두 사람은 서로 다른 시대의 인물이지만, 하나님을 신뢰하고 맡겨진 책임에 순종했다는 공통점이 있어요.";
    }
    if (isTwoJosephs && illustration) {
      illustration.layout = "scene";
      illustration.items = [];
      illustration.title = "성경에 등장하는 두 요셉";
      illustration.caption = "구약의 총리 요셉과 신약의 목수 요셉은 서로 다른 시대에 살았지만, 하나님을 신뢰하며 맡겨진 길을 걸었습니다.";
      illustration.scene = "하나의 가로형 그림을 정확히 좌우 두 개의 큰 장면으로 나눈다. 왼쪽은 창세기의 요셉: 고대 이집트의 곡식 창고와 곡식 자루, 이집트식 건축을 배경으로 총리의 권한을 상징하는 인장 반지를 낀 성인 요셉이 곡식 저장을 감독한다. 오른쪽은 마태복음의 요셉: 1세기 유대 나사렛의 소박한 목공소에서 수염이 난 성인 목수 요셉이 나무를 다듬고 목공 도구를 든다. 두 사람의 시대·장소·옷차림·행동을 분명히 다르게 표현하되 같은 그림체와 같은 인물 비율을 유지한다.";
      illustration.imagePrompt = "Create one wide horizontal diptych illustration with ONLY TWO large equal side-by-side scenes, separated by one simple subtle vertical division. LEFT HALF: Joseph son of Jacob, the Hebrew man who became the governor of Egypt, an adult man in historically inspired ancient Egyptian court linen clothing with a sash and signet ring, standing confidently inside a grand ancient Egyptian grain storehouse, large grain sacks and baskets behind him, supervising stored grain. RIGHT HALF: Joseph, the husband of Mary and earthly guardian of Jesus, an adult Jewish carpenter with a short dark beard in simple first-century Judean clothing, working in a humble Nazareth woodworking shop, holding a wooden hand tool beside a workbench and timber; subtle domestic setting in the background. Make the two identities immediately distinguishable through their different historical settings, clothing and meaningful objects. Both halves must use exactly the same warm hand-drawn 2D storybook art style, soft gouache and watercolor paper texture, consistent dark-brown outlines, identical face proportions, identical line weight, warm earthy palette and gentle natural light. Each half is a single large coherent scene, not a sequence. No extra people in the foreground, no tiny vignettes, no comic panels, no grids, no storyboard, no repeated scenes, no numbers, no letters, no words, no labels, no signs, no captions, no speech bubbles, no watermark. Fill the whole canvas with artwork edge to edge; no blank bands or colored padding.";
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