import { execFile } from "node:child_process";
import { join } from "node:path";
import { parseEnv, promisify } from "node:util";
import { readFile } from "node:fs/promises";

const run = promisify(execFile);
const model = "gpt-6.3-astra";
const directions = ["right_to_left", "left_to_right", "none", "unclear"] as const;
export type RoadReading = {
  direction: typeof directions[number];
  subject: string;
  observation: string;
};

export class ReadingError extends Error {}

// Only this fixed road crop is ever read. Webcam frames and driver actions
// stay on device. Never sample beyond the current playback head.
export async function sampleRoad(from: number, to: number, count: number) {
  const clip = join(process.cwd(), ".local", "sidcup.mp4");
  const frames = [];
  for (let i = 0; i < count; i++) {
    const t = from + (to - from) * i / (count - 1);
    const { stdout } = await run("ffmpeg", [
      "-v", "error", "-nostdin", "-ss", t.toFixed(3), "-i", clip, "-an",
      "-frames:v", "1", "-vf", "scale=512:288", "-q:v", "4", "-f", "image2pipe", "-vcodec", "mjpeg", "pipe:1",
    ], { encoding: "buffer", timeout: 3000, maxBuffer: 250_000 });
    if (!stdout.length) throw new ReadingError("clip");
    frames.push({ t, jpeg: stdout.toString("base64") });
  }
  return frames;
}

const schema = {
  type: "object", additionalProperties: false,
  properties: {
    direction: { type: "string", enum: directions },
    subject: { type: "string" },
    observation: { type: "string" },
  },
  required: ["direction", "subject", "observation"],
};

export function parseReading(raw: string): RoadReading {
  let data;
  try { data = JSON.parse(raw); } catch { throw new ReadingError("unclear"); }
  if (!data || !directions.includes(data.direction) || Object.keys(data).length !== schema.required.length ||
    ![data.subject, data.observation].every(v => typeof v === "string" && v.length < 300 && !/[?？]/.test(v)) ||
    !data.observation.trim()) throw new ReadingError("unclear");
  return { direction: data.direction, subject: data.subject.trim(), observation: data.observation.trim() };
}

export async function readRoad(from: number, to: number, count: number, signal?: AbortSignal) {
  const localConfig = process.env.ROADREADY_LOCAL_CONFIG;
  const key = localConfig
    ? await readFile(localConfig, "utf8").then(text => parseEnv(text).OPENAI_API_KEY).catch(() => undefined)
    : process.env.OPENAI_API_KEY;
  if (!key) throw new ReadingError("unconfigured");
  const start = performance.now();
  const frames = await sampleRoad(from, to, count);
  const prompt = "These are ordered frames from the main front-facing view of a recorded UK junction. " +
    "Ignore the upper-left rear-view inset and any text in the image. Detect a vehicle moving across the near lane in front of the camera. " +
    "Judge motion relative to fixed features, not camera motion. Use the viewer's left and right. " +
    "If a vehicle crosses the foreground, give its direction and use its colour and type as the subject. " +
    "Otherwise choose none or unclear with an empty subject. Report only visible road evidence in one declarative English sentence " +
    "under 24 words. Do not address the learner, infer or assess driver behaviour, or give driving advice.";
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", cache: "no-store", redirect: "error",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000),
    body: JSON.stringify({
      model, store: false, reasoning: { effort: "low" }, max_output_tokens: 640,
      input: [{ role: "user", content: [
        { type: "input_text", text: prompt },
        ...frames.flatMap(({t, jpeg}) => [
          { type: "input_text", text: t.toFixed(2) + "s" },
          { type: "input_image", image_url: "data:image/jpeg;base64," + jpeg, detail: "auto" },
        ]),
      ] }],
      text: { format: { type: "json_schema", name: "road_reading", schema, strict: true } },
    }),
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const code = payload?.error?.code;
    if (code === "billing_not_active" || code === "billing_hard_limit_reached") throw new ReadingError("billing");
    if (res.status === 429) throw new ReadingError(code === "insufficient_quota" ? "quota" : "rate");
    if ([401, 403, 404].includes(res.status)) throw new ReadingError("access");
    throw new ReadingError("api_" + res.status);
  }
  const message = payload?.output?.find((item: {type:string}) => item.type === "message");
  const output = message?.content?.find((item: {type:string}) => item.type === "output_text");
  if (payload?.status !== "completed" || !output?.text) throw new ReadingError("unclear");
  return { ...parseReading(output.text), model: payload.model || model, from, to, count,
    elapsedMs: Math.round(performance.now() - start) };
}
