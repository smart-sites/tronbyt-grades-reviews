// Offline tests: runs the app with Pixlet against a local fake Grades.com API.
// No API key and no network are needed.
//
//   node test/run_tests.mjs [path-to-pixlet]
//
// The fake API answers on 127.0.0.1. The scenario is picked from the key the
// app sends (gk_test_<scenario>), so each render gets its own answers.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const appFile = join(here, "..", "apps", "gradesreviews", "grades_reviews.star");
const pixlet = process.argv[2] || process.env.PIXLET || "pixlet";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
const COMPANIES = [
  { uuid: A, name: "Wrenfield Dental", location_nickname: "Midtown" },
  { uuid: B, name: "Oak Plumbing" },
];
const STATS = { [A]: { total: 1234, average_rating: 4.66 }, [B]: { total: 10, average_rating: 3.0 } };
const UNANSWERED = { [A]: 3, [B]: 0 };
const NEWEST = {
  [A]: [{ uuid: "r1", rating: 5, author: "Jane D.", text: "Great  fast\nservice", needs_reply: true }],
  [B]: [],
};

const seen = [];

function send(res, status, body) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(raw);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const auth = req.headers.authorization || "";
  seen.push({ path: url.pathname, query: Object.fromEntries(url.searchParams), auth, accept: req.headers.accept });
  if (!auth.startsWith("Bearer gk_test_")) return send(res, 401, { title: "Unauthorized" });
  const scenario = auth.slice("Bearer gk_test_".length);
  if (scenario === "401") return send(res, 401, { title: "Unauthorized" });
  if (scenario === "403") return send(res, 403, { title: "Forbidden", detail: "Key lacks reviews:read." });
  if (scenario === "429") return send(res, 429, { title: "Too Many Requests" });
  if (scenario === "500") return send(res, 500, { title: "Server Error" });
  if (scenario === "junk") return send(res, 200, "<html>not json</html>");
  const parts = url.pathname.split("/");
  if (url.pathname === "/api/v1/companies") {
    if (scenario === "empty") return send(res, 200, { data: [], meta: { has_more: false } });
    return send(res, 200, { data: [{ uuid: "../bad", name: "Bad" }, ...COMPANIES], meta: { has_more: false } });
  }
  if (parts[3] === "companies" && parts.length === 6) {
    const [, , , , uuid, what] = parts;
    if (!STATS[uuid]) return send(res, 404, { title: "Not Found" });
    if (what === "stats") {
      if (scenario === "stats404") return send(res, 404, { title: "Not Found" });
      return send(res, 200, { data: STATS[uuid] });
    }
    if (what === "reviews" && url.searchParams.get("needs_reply") === "true") {
      return send(res, 200, { data: [], meta: { total: UNANSWERED[uuid] } });
    }
    if (what === "reviews") {
      return send(res, 200, { data: NEWEST[uuid].slice(0, Number(url.searchParams.get("limit") || 5)), meta: {} });
    }
  }
  return send(res, 404, { title: "Not Found" });
});

await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = `http://127.0.0.1:${server.address().port}/api/v1`;

const source = readFileSync(appFile, "utf8");
if (!source.includes('API_BASE = "https://app.grades.com/api/v1"')) throw new Error("API_BASE line not found");
if (!source.includes("\ndef main(config):")) throw new Error("main() not found");
const testCode = readFileSync(join(here, "tests.star"), "utf8");
const work = mkdtempSync(join(tmpdir(), "grades-tronbyt-"));
const testApp = join(work, "grades_reviews_test.star");
writeFileSync(
  testApp,
  source
    .replace('API_BASE = "https://app.grades.com/api/v1"', `API_BASE = "${base}"`)
    .replace("\ndef main(config):", "\ndef app_main(config):") +
    "\n" + testCode,
);

const scenarios = ["unit", "ok", "pick", "toggles", "unknown_business", "empty", "options",
  "401", "403", "429", "500", "stats404", "junk"];
let failed = 0;

// Async on purpose: a blocking spawn would stop the fake API from answering.
function render(args) {
  return new Promise((resolve) => {
    const child = spawn(pixlet, ["render", testApp, ...args, "-o", join(work, "out.webp")]);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (err) => resolve({ status: -1, stdout, stderr: String(err) }));
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

for (const scenario of scenarios) {
  const key = `gk_test_${scenario}`;
  const args = [`scenario=${scenario}`];
  if (scenario !== "unit") args.push(`api_key=${key}`);
  seen.length = 0;
  const out = await render(args);
  const text = (out.stdout || "") + (out.stderr || "");
  const ok = out.status === 0 && text.includes(`PASS ${scenario}`);
  const problems = [];
  if (!ok) problems.push(text.trim().split("\n").slice(-5).join("\n"));
  if (scenario === "unit" && seen.length !== 0) problems.push("sample mode made HTTP requests");
  for (const r of seen) {
    if (r.auth !== `Bearer ${key}`) problems.push(`wrong Authorization header on ${r.path}`);
    if (r.accept !== "application/json") problems.push(`wrong Accept header on ${r.path}`);
  }
  if (scenario === "ok") {
    const paths = seen.map((r) => r.path + (Object.keys(r.query).length ? "?" + new URLSearchParams(r.query) : ""));
    for (const want of [
      "/api/v1/companies?limit=100",
      `/api/v1/companies/${A}/stats`,
      `/api/v1/companies/${A}/reviews?needs_reply=true&limit=1&include_total_quantity=true`,
      `/api/v1/companies/${A}/reviews?limit=1`,
    ]) {
      if (!paths.includes(want)) problems.push(`missing request ${want}`);
    }
    if (seen.some((r) => r.path.includes("..") || r.path.includes("bad"))) problems.push("requested an invalid business id");
  }
  if (problems.length) {
    failed++;
    console.log(`FAIL ${scenario}\n  ${problems.join("\n  ")}`);
  } else {
    console.log(`ok   ${scenario} (${seen.length} requests)`);
  }
}

server.close();
rmSync(work, { recursive: true, force: true });
if (failed) {
  console.log(`${failed} of ${scenarios.length} scenarios failed`);
  process.exit(1);
}
console.log(`all ${scenarios.length} scenarios passed`);
