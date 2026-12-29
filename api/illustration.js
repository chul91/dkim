import { get, put } from "@vercel/blob";
import { randomUUID } from "node:crypto";
import { verifyUser } from "./_session.js";

// Cloudflare Free provides 10,000 shared Neurons/day. At ~57.6 Neurons per 1024x768, 4-step FLUX image, 150/day reserves a safety margin.
const DAILY_LIMIT = 150;
const MODEL = "@cf/black-forest-labs/flux-1-schnell";

function utcDate() {
  return new Date().toISOString().slice(0, 10);
}
function userKey(userId) {
  return Buffer.from(userId).toString("base64url");
}
function usagePath(user, date) {
  // One site-wide counter protects the Cloudflare account's shared free Neuron pool.
  return "faith-illustrations/usage/global/" + date + ".json";
}
async function readJson(path) {
  try {
    const result = await get(path, { access: "private", useCache: false });
    if (!result || result.statusCode !== 200) return {};
    return JSON.parse(await new Response(result.stream).text());
  } catch { return {}; }
}
async function writeJson(path, value) {
  await put(path, JSON.stringify(value), {
    access: "private", addRandomSuffix: false, allowOverwrite: true,
    contentType: "application/json"
  });
}
function buildPrompt(data) {
  const imagePrompt = String(data?.imagePrompt || data?.scene || data?.caption || data?.title || "")
    .replace(/\\s+/g, " ").trim();
  const items = Array.isArray(data?.items) ? data.items.slice(0, 9) : [];
  const fixedStyle = "One cohesive wide 2D storybook illustration, hand-painted soft gouache and watercolor on subtly textured paper. Consistent MY FAITH style: warm earthy colors, clean dark-brown outlines, gentle daylight, natural anatomy and expressive faces. Keep this exact style in every image. No pixel art, 3D, photorealism, anime, text, letters, numbers, labels, speech bubbles, logos, watermarks, borders or blank bands. Fill the canvas.";
  const sceneBrief = imagePrompt.slice(0, 1120);
  if (data?.layout === "concept_grid" && items.length) {
    const sceneList = items.map((item, i) =>
      (i + 1) + ". " + String(item?.label || "") + ": " + String(item?.description || item?.symbol || "")
    ).join("; ").slice(0, 650);
    const gridRule = " Show exactly " + items.length + " distinct, large, complete scenes in a clear balanced grid. Each scene must depict its own action and objects; do not omit, merge or duplicate scenes. Scene details: ";
    return (fixedStyle + gridRule + sceneList + " Overall context: " + sceneBrief).slice(0, 2000);
  }
  const composition = " Depict this exact scene literally with large, clear subjects and a recognizable setting. For two compared people, show only two large side-by-side scenes, not many panels. No unrelated decorative elements. Scene: ";
  return (fixedStyle + composition + sceneBrief).slice(0, 2000);
}

export default async function handler(req, res) {
  const userId = verifyUser(req);
  if (!userId) return res.status(401).json({ error: "로그인이 만료됐어요. 다시 로그인해 주세요." });
  const user = userKey(userId);
  if (req.method === "GET") {
    const path = String(req.query?.path || "");
    const prefix = "faith-illustrations/" + user + "/";
    if (!path.startsWith(prefix) || !/^faith-illustrations\/[A-Za-z0-9_-]+\/[0-9]{4}-[0-9]{2}-[0-9]{2}\/[A-Za-z0-9_-]+\.jpg$/.test(path)) {
      return res.status(400).json({ error: "이미지 경로가 올바르지 않습니다." });
    }
    try {
      const file = await get(path, { access: "private", useCache: false });
      if (!file || file.statusCode !== 200) return res.status(404).json({ error: "이미지를 찾을 수 없습니다." });
      const bytes = Buffer.from(await new Response(file.stream).arrayBuffer());
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", "private, max-age=86400");
      return res.status(200).send(bytes);
    } catch (error) {
      console.error("Illustration read failed", error);
      return res.status(404).json({ error: "이미지를 불러오지 못했어요." });
    }
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "지원하지 않는 요청입니다." });
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiToken = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !apiToken) {
    return res.status(200).json({ imageUnavailable: true, reason: "not_configured" });
  }

  const date = utcDate();
  const path = usagePath(user, date);
  let usage = await readJson(path);
  let used = Math.max(0, Number(usage.count) || 0);
  if (used >= DAILY_LIMIT) {
    return res.status(200).json({ limitReached: true, remaining: 0, resetAt: "매일 오전 9:00 (한국 시간)" });
  }

  // Reserve one of the shared daily image slots before making the external request.
  await writeJson(path, { date, count: used + 1 });
  try {
    const prompt = buildPrompt(req.body?.illustration || {});
    const response = await fetch(
      "https://api.cloudflare.com/client/v4/accounts/" + encodeURIComponent(accountId) + "/ai/run/" + MODEL,
      {
        method: "POST",
        headers: { Authorization: "Bearer " + apiToken, "Content-Type": "application/json" },
        body: JSON.stringify({ prompt, steps: 4 })
      }
    );
    const data = await response.json().catch(() => ({}));
    const image = data?.result?.image;
    if (!response.ok || !image || typeof image !== "string") {
      throw new Error("Cloudflare image request failed: " + (data?.errors?.[0]?.message || response.status));
    }
    const bytes = Buffer.from(image, "base64");
    if (!bytes.length || bytes.length > 8_000_000) throw new Error("Generated image size is invalid.");
    const imagePath = "faith-illustrations/" + user + "/" + date + "/" + randomUUID() + ".jpg";
    await put(imagePath, bytes, {
      access: "private", addRandomSuffix: false, allowOverwrite: false,
      contentType: "image/jpeg"
    });
    return res.status(200).json({ imagePath, remaining: DAILY_LIMIT - used - 1 });
  } catch (error) {
    // Return the reserved slot on failure; the Bible answer remains available.
    try {
      usage = await readJson(path);
      await writeJson(path, { date, count: Math.max(0, (Number(usage.count) || 1) - 1) });
    } catch {}
    console.error("Cloudflare illustration generation failed", error);
    return res.status(200).json({ imageUnavailable: true, reason: "generation_failed" });
  }
}
