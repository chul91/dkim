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
  const imagePrompt = String(data?.imagePrompt || data?.scene || data?.caption || data?.title || "").slice(0, 1800);
  const items = Array.isArray(data?.items) ? data.items.slice(0, 9) : [];
  const fixedStyle = "Create one polished wide hand-drawn 2D storybook illustration. Use the same permanent MY FAITH art direction on every request: soft gouache and watercolor on subtly textured paper, consistent clean dark-brown outlines, identical natural face proportions, identical line weight, softly layered painterly color, warm earthy palette, gentle natural daylight, believable anatomy, clear focal subjects and a carefully painted background. Preserve this exact visual identity across all images; change only the scene content. No pixel art, no visible pixel grid, no 3D, no photorealism, no anime, no mixed media, no style changes. Never draw text, letters, Korean characters, English words, numbers, labels, signs, captions, speech bubbles, logos or watermark. Fill the canvas with the illustration; no blank color bands, frames or padding.";
  if (data?.layout === "concept_grid" && items.length) {
    const grid = "Create exactly " + items.length + " distinct complete illustrated scenes in a balanced grid. Every cell must show its own unique action and recognizable objects matching the corresponding numbered scene in the English visual brief. Keep all cells fully visible, do not omit, merge, duplicate or replace any scene. No words or labels inside the artwork.";
    return (fixedStyle + " " + grid + " English visual brief for all scenes: " + imagePrompt).slice(0, 3800);
  }
  return (fixedStyle + " Depict this exact scene with clear, large subjects. Follow the visual brief literally. If two subjects are compared, use only two large side-by-side scenes, never a grid or many small panels. Keep the composition simple and immediately readable: " + imagePrompt + " No extra decorative scenes or unrelated objects.").slice(0, 3800);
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
        body: JSON.stringify({ prompt, steps: 4, width: 1024, height: 768 })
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
