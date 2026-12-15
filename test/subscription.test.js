const test = require("node:test");
const assert = require("node:assert/strict");
const { Subscription } = require("../app/codex");
const { Speech } = require("../app/speech");
class Mock {
  messages = [];
  account() {
    return true;
  }
  async request(method, p) {
    this.messages.push({ method, p });
    if (method === "model/list")
      return { data: [{ model: "mock", inputModalities: ["audio", "image"] }] };
    if (method === "thread/start") return { thread: { id: "test" } };
    if (method === "turn/start") return { turn: { id: "turn" } };
  }
  send(msg) {
    this.messages.push(msg);
  }
  close() {}
}
function client(Transport = Mock, overrides = {}) {
  const events = [];
  const bot = new Subscription(
    null,
    {
      arm() {},
      cancel() {},
      status() {},
      preferences: "",
      frame: async () => {
        events.push("frame");
        return "sample";
      },
      act: async (steps) => {
        events.push(steps);
      },
      done: (s) => events.push(s),
      error: (e) => events.push(e),
      ...overrides,
    },
    Transport,
  );
  return { bot, events };
}
const tool = {
  id: 1,
  method: "item/tool/call",
  params: {
    threadId: "test",
    turnId: "turn",
    tool: "desktop",
    arguments: { steps: [{ action: "label", x: 123, y: 456, text: "Hi" }] },
  },
};
test("no account means no screen capture or API fallback", async () => {
  const { bot, events } = client(
    class extends Mock {
      account() {
        return false;
      }
    },
  );
  await assert.rejects(bot.ask("hello"), /Sign in/);
  assert(!events.includes("frame"));
  assert(bot.closed);
});
test("one ephemeral ChatGPT thread handles screen, tools, feedback and audio", async () => {
  const { bot, events } = client();
  await bot.ask("hello");
  const msgs = bot.server.messages;
  assert.equal(msgs[1].p.ephemeral, true);
  assert.equal(msgs[1].p.approvalPolicy, "never");
  assert.deepEqual(msgs[2].p.input[0], { type: "image", url: "sample" });
  await bot.receive(tool);
  assert.deepEqual(events, ["frame", tool.params.arguments.steps, "frame"]);
  assert.equal(msgs.at(-1).result.contentItems[1].imageUrl, "sample");
  await bot.receive({
    method: "turn/completed",
    params: { threadId: "test", turn: { id: "turn", status: "completed" } },
  });
  await bot.ask(null, "audio");
  assert.equal(msgs.at(-1).p.input[1].type, "audio");
  assert.equal(msgs.filter((m) => m.method === "thread/start").length, 1);
});
test("no desktop action after interruption", async () => {
  const { bot, events } = client();
  await bot.ask("hello");
  bot.interrupt();
  await bot.receive(tool);
  assert.equal(bot.server.messages.at(-1).result.success, false);
  assert.deepEqual(events, ["frame"]);
});
test("ChatGPT can correct an oversized batch once before any actions run", async () => {
  const { bot, events } = client();
  await bot.ask("play");
  const moves = Array.from({ length: 8 }, () => ({
    action: "press",
    text: "down",
  }));
  const oversized = {
    ...tool,
    params: {
      ...tool.params,
      arguments: { steps: [...moves, { action: "wait", seconds: 0.3 }] },
    },
  };
  await bot.receive(oversized);
  assert.deepEqual(events, ["frame"]);
  const { id, result } = bot.server.messages.at(-1);
  assert.equal(id, oversized.id);
  assert.equal(result.success, false);
  assert.match(
    result.contentItems[0].text,
    /at most 8 actions including waits/,
  );
  await bot.receive({
    ...tool,
    id: 2,
    params: { ...tool.params, arguments: { steps: moves } },
  });
  assert.deepEqual(events, ["frame", moves, "frame"]);
  await assert.rejects(bot.receive({ ...oversized, id: 3 }), /Expected 1–8/);
  assert.deepEqual(events, ["frame", moves, "frame"]);
});
test("local speech segmentation rejects short noises and sends a WAV after pause", () => {
  const clips = [];
  let starts = 0;
  const speech = new Speech(
    () => starts++,
    (url) => clips.push(Buffer.from(url.split(",")[1], "base64")),
  );
  const quiet = Buffer.alloc(960);
  const loud = Buffer.alloc(960, 20);
  speech.push(loud);
  for (let i = 0; i < 30; i++) speech.push(quiet);
  assert.equal(starts, 0);
  for (let i = 0; i < 10; i++) speech.push(loud);
  for (let i = 0; i < 18; i++) speech.push(quiet);
  assert.equal(starts, 1);
  assert.equal(clips.length, 1);
  assert.equal(clips[0].toString("ascii", 0, 4), "RIFF");
  assert.equal(clips[0].readUInt32LE(24), 24000);
  assert.equal(clips[0].readUInt32LE(40), clips[0].length - 44);
});
test("Fast requires an advertised tier and explicit selection", async () => {
  class Fast extends Mock {
    async request(method, p) {
      const result = await super.request(method, p);
      if (method === "model/list")
        result.data[0].serviceTiers = [{ id: "priority", name: "Fast" }];
      return result;
    }
  }
  for (const [transport, speed, expected] of [
    [Fast, "priority", "priority"],
    [Mock, "priority", undefined],
    [Fast, "", undefined],
  ]) {
    const { bot } = client(transport, { speed });
    await bot.ask("test");
    assert.equal(bot.server.messages.at(-1).p.serviceTierForTurn, expected);
    assert.equal(bot.speech.pauseBlocks, expected ? 13 : 18);
  }
});
