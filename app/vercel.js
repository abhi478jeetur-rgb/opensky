const ChatCompletions = require("./chat-completions");
const { ready, transcribe } = require("./local-services");

const base = "https://ai-gateway.vercel.sh/v1";
async function gatewayModels(request = fetch) {
  const response = await request(base + "/models", {
    signal: AbortSignal.timeout(8000),
    redirect: "error",
  });
  if (!response.ok) throw Error("Vercel AI Gateway model list unavailable.");
  const { data } = await response.json();
  return data
    .filter(
      (m) =>
        m.type === "language" &&
        m.modalities?.input?.includes("image") &&
        m.modalities?.output?.includes("text") &&
        (m.supported_parameters?.includes("tools") ??
          m.tags?.includes("tool-use")) &&
        !/(?:-|:|\/)batch$/.test(m.id),
    )
    .map(({ id }) => ({ id }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

class Vercel extends ChatCompletions {
  static label = "Vercel AI Gateway";
  static endpoint = base + "/chat/completions";
  static rate = 16000;

  constructor(...args) {
    super(...args);
    this.speech.pauseBlocks = 13;
  }
  voiceReady() {
    return ready("whisper", this.request);
  }
  transcribe(audio, signal) {
    return transcribe(audio, this.request, signal, this.language);
  }
}
module.exports = { Vercel, gatewayModels };
