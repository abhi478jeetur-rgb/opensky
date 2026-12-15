// Re-score saved normalized coordinates against the original PNGs. The logs
// keep the box and hit flag from the original run for independent comparison.
const fs = require("node:fs");
const path = require("node:path");
const { controls, score } = require("./pointing");
const root = path.join(__dirname, "../docs");
function rows(name) {
  return fs
    .readFileSync(path.join(root, "benchmarks", name + ".jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
}
function median(numbers) {
  if (!numbers.length || !numbers.every(Number.isFinite))
    throw Error("Missing time");
  const sorted = numbers.toSorted((a, b) => a - b);
  return (
    (sorted[Math.floor((sorted.length - 1) / 2)] +
      sorted[Math.floor(sorted.length / 2)]) /
    2
  );
}
function pointing(name) {
  const [setup, ...runs] = rows(name);
  if (runs.length !== controls.length)
    throw Error("Unexpected fixture count for " + name);
  const results = controls.map(([screen, target, box], index) => {
    const entry = runs[index];
    if (entry.screen !== screen || entry.target !== target)
      throw Error("Unexpected target in " + name);
    const png = fs.readFileSync(
      path.join(root, "screenshots", screen + ".png"),
    );
    const { x, y, hit } = score(png, box, entry.point);
    return { screen, ms: entry.ms, x, y, original: entry.hit, hit };
  });
  const times = results.map((r) => r.ms);
  return {
    name,
    model: setup.model,
    medianMs: median(times),
    min: Math.min(...times),
    max: Math.max(...times),
    original: results.filter((r) => r.original).length,
    hits: results.filter((r) => r.hit).length,
    results,
  };
}
const vision = [
  ["qwen3-vl-2b", "Qwen3-VL 2B"],
  ["gemma3-4b", "Gemma 3 4B"],
  ["studio-qwen4", "Qwen4 35B-A3B"],
  ["qwen3-vl-4b", "Qwen3-VL 4B"],
  ["qwen3-vl-8b", "Qwen3-VL 8B"],
];
if (require.main === module) {
  const data = fs
    .readdirSync(path.join(root, "benchmarks"))
    .filter((f) => /^(?:qwen|gemma|studio).*\.jsonl$/.test(f))
    .map((f) => pointing(f.slice(0, -6)));
  console.table(data.map(({ results, ...run }) => run));
  for (const file of [
    "whisper",
    "whisper-repeat",
    "minicpm-start",
    "minicpm-warm",
    "minicpm-saver",
    "minicpm-saver-repeat",
  ]) {
    const attempts = rows(file).filter((r) => r.ms != null);
    const speech = file.startsWith("whisper");
    console.log(
      file,
      speech ? "warm median (ms)" : "median (ms)",
      median(attempts.slice(speech ? 1 : 0).map((s) => s.ms)),
      "correct",
      attempts.filter((s) => s.hit).length,
      "of",
      attempts.length,
    );
  }
  for (const provider of ["google", "openrouter"]) {
    const attempts = rows("gemini").filter((r) => r.provider === provider);
    console.log(
      provider,
      "setup (ms)",
      median(attempts.map((s) => s.setupMs)),
      "first action (ms)",
      median(attempts.map((s) => s.actionMs)),
    );
  }
  console.log("Local labels (ms)", median(rows("overlay")[0].labelMs));
}
module.exports = { rows, vision, pointing, median };
