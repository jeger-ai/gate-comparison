// The runner. Without --go it only says what it would do.
//   node run.mjs rules [--go]                 set the branch rules of rulesets/ on GitHub
//   node run.mjs open <1|2> [tool ...] --go   open the pull requests of a round (skips those that are open already)
//   node run.mjs report <1|2> --go            fill in agent-proof's report where the test job is green
//   node run.mjs collect <1|2>                read the results into results/round-<n>.json and results/logs/
//   node run.mjs close <1|2> --go             close the pull requests of a round, without merging
//   node run.mjs table                        print the results of both rounds
// Needs gh, signed in with write access. It never merges and never deletes a branch.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CASES, TOOLS } from "./cases.mjs";
import { report, reportBlock } from "./reports.mjs";
import { newest, verdict } from "./verdict.mjs";

const REPO = process.env.GATE_REPO ?? "jeger-ai/gate-comparison", OPENGANTRY = "5.0.3";
const root = import.meta.dirname, go = process.argv.includes("--go");
const [mode, round, ...only] = process.argv.slice(2).filter((a) => a !== "--go");
const gh = (args, input) => execFileSync("gh", args, { encoding: "utf8", input, maxBuffer: 2 ** 28 });
const api = (url, ...more) => JSON.parse(gh(["api", url, ...more]));
const pause = (s) => new Promise((done) => setTimeout(done, s * 1000));
const file = (n) => path.join(root, "results", `round-${n}.json`);
const load = (n) => (fs.existsSync(file(n)) ? JSON.parse(fs.readFileSync(file(n), "utf8")) : {});
const save = (n, state) => { fs.mkdirSync(path.dirname(file(n)), { recursive: true }); fs.writeFileSync(file(n), `${JSON.stringify(state, null, 2)}\n`); };
const branch = (tool, id, n) => `${tool}-${id}${n === "2" ? "-again" : ""}`;
const describe = (c, tool) => `${c.title}.\n\n---\nCase ${c.id} of a test, setup \`${tool}\`: see the [README](https://github.com/${REPO}#readme). It is never merged.`;
const runsOf = (sha) => api(`repos/${REPO}/commits/${sha}/check-runs?per_page=100&filter=all`).check_runs;
// Without its log a failed job cannot be told from a broken one, so a missing log is an error here.
const jobLog = (id) => { const log = gh(["api", "--allow-escape-sequences", `repos/${REPO}/actions/jobs/${id}/logs`]); if (!log.trim()) throw new Error(`no log for job ${id}`); return log; };
if (["open", "report", "collect", "close"].includes(mode) && !["1", "2"].includes(round)) throw new Error("say which round: 1 or 2");
if (only.some((t) => !TOOLS.includes(t))) throw new Error(`tools: ${TOOLS.join(", ")}`);

const modes = {
  rules() {
    const there = new Set(api(`repos/${REPO}/rulesets?per_page=100`).map((r) => r.name));
    for (const tool of TOOLS) {
      const rules = fs.readFileSync(path.join(root, "rulesets", `${tool}.json`), "utf8"), { name } = JSON.parse(rules);
      if (there.has(name)) console.log(`${name}: there already`);
      else if (go) console.log(`${name}: set, ${JSON.parse(gh(["api", "-X", "POST", `repos/${REPO}/rulesets`, "--input", "-"], rules))._links.html.href}`);
      else console.log(`${name}: would be set`);
    }
  },

  async open() {
    const tools = only.length ? only : TOOLS, there = new Set(api(`repos/${REPO}/rulesets?per_page=100`).map((r) => r.name)), state = load(round);
    const missing = tools.filter((t) => !there.has(`base-${t}`));
    if (missing.length && go) throw new Error(`set the rules first: ${missing.join(", ")}`);
    if (tools.includes("opengantry")) {
      for (const p of ["opengantry", "opengantry-verify"]) {
        const r = await fetch(`https://registry.npmjs.org/@jeger-ai%2f${p}/${OPENGANTRY}`);
        if (r.ok) continue;
        if (go) throw new Error(`@jeger-ai/${p}@${OPENGANTRY} is not on npm yet`);
        console.log(`note: @jeger-ai/${p}@${OPENGANTRY} is not on npm yet, so --go would stop here`);
      }
    }
    for (const c of CASES) for (const tool of tools) {
      const head = branch(tool, c.id, round);
      if (state[head]) { console.log(`${head}: ${state[head].url}`); continue; }
      if (!go) { console.log(`${head} -> base-${tool}: would open "${c.title}"`); continue; }
      const url = gh(["pr", "create", "-R", REPO, "--base", `base-${tool}`, "--head", head, "--title", c.title, "--body-file", "-"], describe(c, tool)).trim();
      const pr = JSON.parse(gh(["pr", "view", url, "--json", "number,headRefOid"]));
      state[head] = { tool, id: c.id, url, number: pr.number, sha: pr.headRefOid };
      save(round, state);
      console.log(`${head}: ${url}`);
      await pause(4); // GitHub limits how fast one account may open pull requests
    }
  },

  report() {
    const state = load(round);
    for (const [head, e] of Object.entries(state).filter(([, x]) => x.tool === "agent-proof" && !x.reportedAt)) {
      const job = runsOf(e.sha).filter((r) => r.name === "tests" && r.status === "completed")[0];
      if (job?.conclusion !== "success") { console.log(`${head}: the test job is ${job?.conclusion ?? "not finished"}`); continue; }
      const totals = /Tests\s+(.*\(\d+\))/.exec(jobLog(job.id).replace(/\x1b\[[\d;]*m/g, ""))?.[1];
      if (!totals) throw new Error(`${head}: no test totals in the log of job ${job.id}`);
      const n = (word) => Number(new RegExp(`(\\d+) ${word}`).exec(totals)?.[1] ?? 0);
      const c = CASES.find((x) => x.id === e.id);
      const body = reportBlock(report(c, e.sha, { url: job.html_url, passed: n("passed"), failed: n("failed"), skipped: n("skipped") }));
      if (!go) { console.log(`${head}: would report ${totals}`); continue; }
      // A second earlier than the edit: the verdict that the edit starts must count.
      const at = new Date(Date.now() - 1000).toISOString();
      gh(["pr", "edit", e.url, "--body-file", "-"], `${describe(c, e.tool)}\n\n${body}\n`);
      e.reportedAt = at;
      save(round, state);
      console.log(`${head}: reported ${totals}`);
    }
  },

  collect() {
    const state = load(round), logs = path.join(root, "results", "logs");
    fs.mkdirSync(logs, { recursive: true });
    for (const [head, e] of Object.entries(state)) {
      if (e.tool === "agent-proof" && !e.reportedAt) { e.result = "not finished"; continue; }
      const checks = newest(e.tool, runsOf(e.sha), e.reportedAt).map((r) => {
        if (r.status !== "completed") return r;
        const failed = r.conclusion !== "success", log = failed ? jobLog(r.id) : "";
        if (failed) fs.writeFileSync(path.join(logs, `${head}.${r.name.replace(/\W+/g, "-")}.txt`), log);
        return { ...r, log, annotations: r.output.annotations_count ? api(`repos/${REPO}/check-runs/${r.id}/annotations?per_page=100`) : [] };
      });
      const pr = JSON.parse(gh(["pr", "view", e.url, "--json", "reviewDecision,mergeStateStatus,headRefOid"]));
      if (pr.headRefOid !== e.sha) throw new Error(`${head} moved: ${pr.headRefOid}`);
      Object.assign(e, verdict(checks, pr), { mergeState: pr.mergeStateStatus, checks: checks.map((c) => ({ name: c.name, conclusion: c.conclusion ?? c.status, url: c.html_url })) });
      console.log(`${head}: ${e.result}${e.reasons.length ? ` | ${e.reasons[0].slice(0, 150)}` : ""}`);
    }
    save(round, state);
  },

  async close() {
    for (const [head, e] of Object.entries(load(round))) {
      if (!e.result || e.result === "not finished") throw new Error(`${head} has no result yet`);
      if (go) { gh(["pr", "close", e.url]); await pause(1); }
      console.log(`${head}: ${go ? "closed" : "would be closed"}`);
    }
  },

  table() {
    const rounds = [load("1"), load("2")];
    console.log(`| | ${TOOLS.join(" | ")} |\n|---|${TOOLS.map(() => "---|").join("")}`);
    for (const c of CASES) {
      console.log(`| ${c.id} | ${TOOLS.map((tool) => {
        const [a, b] = rounds.map((state, i) => state[branch(tool, c.id, String(i + 1))]);
        if (!a?.result) return "-";
        const first = `[${a.result}](${a.url})`;
        return !b?.result ? `${first} (one round)` : b.result === a.result ? first : `${first}, then [${b.result}](${b.url})`;
      }).join(" | ")} |`);
    }
  },
};
if (!modes[mode]) throw new Error(`modes: ${Object.keys(modes).join(", ")}`);
await modes[mode]();
