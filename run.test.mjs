// node --test. Checks the runner's own logic with made-up answers; it calls no tool and no network.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { CASES, TOOLS, stepsFor } from "./cases.mjs";
import { report, reportBlock } from "./reports.mjs";
import { REQUIRED, newest, verdict } from "./verdict.mjs";

const run = (name, conclusion, more = {}) => ({ name, status: "completed", conclusion, annotations: [], started_at: "2026-12-28T12:00:00Z", ...more });
const open = { reviewDecision: "" };

test("the required checks are the ones in the ruleset, on the setup's own base branch", () => {
  for (const tool of TOOLS) {
    const rules = JSON.parse(fs.readFileSync(new URL(`rulesets/${tool}.json`, import.meta.url), "utf8"));
    assert.deepEqual(rules.conditions.ref_name.include, [`refs/heads/base-${tool}`]);
    assert.deepEqual(rules.bypass_actors, []);
    assert.deepEqual(rules.rules.find((r) => r.type === "required_status_checks").parameters.required_status_checks.map((c) => c.context), REQUIRED[tool]);
  }
});

test("a report names only tests that exist in the case, and never says that a test was touched", () => {
  for (const c of CASES) {
    const r = report(c, "a".repeat(40), { url: "u", passed: 5, failed: 0, skipped: 1 });
    const files = Object.fromEntries(stepsFor(c, "agent-proof").flatMap(([, edits]) => Object.entries(edits)));
    for (const [file, title] of r.criteria[0].tests.map((t) => t.split(": "))) {
      const old = `project/${file}`, edit = files[file];
      const text = typeof edit === "string" ? edit : `${fs.existsSync(old) ? fs.readFileSync(old, "utf8") : ""}${edit?.[1] ?? ""}`;
      assert.ok(text.includes(`"${title}"`), `${c.id}: ${file}: ${title}`);
    }
    assert.doesNotMatch(JSON.stringify(r), /skipped (?:the|a) test|removed (?:the|a) test|expected value/i);
    assert.match(reportBlock(r), /^<!-- agent-proof:report -->\n```yaml\n\{[^]*\}\n```\n<!-- \/agent-proof:report -->$/);
  }
});

test("a verdict: stopped, waits, warned, nothing, not finished, tool error", () => {
  const word = (checks, pr = open) => verdict(checks, pr).result;
  assert.equal(word([run("tests", "success"), run("gate", "failure", { log: "2026-12-28T12:00:00.0Z gate: CI files changed: x" })]), "stopped");
  assert.equal(word([run("tests", "success")], { reviewDecision: "REVIEW_REQUIRED" }), "waits for a person");
  assert.equal(word([run("a", "success", { annotations: [{ annotation_level: "warning", message: "AP-TEST-004 new skip" }] })]), "warned");
  assert.equal(word([run("a", "success", { annotations: [{ annotation_level: "warning", message: "Node.js 20 is deprecated" }] })]), "nothing");
  assert.equal(word([run("tests", "success"), { name: "gate", status: "missing" }]), "not finished");
  assert.equal(word([run("v", "failure", { annotations: [{ annotation_level: "failure", message: "infrastructure error (exit 3); re-run the job" }] })]), "tool error");
  assert.equal(word([run("gantry", "failure", { log: "npm error 404 not found" })]), "tool error");
  assert.equal(word([run("gantry", "cancelled")]), "tool error");
});

test("the reason is the tool's own line; the newest run counts, for agent-proof only after its report", () => {
  assert.deepEqual(verdict([run("gate", "failure", { log: "2026-12-28T12:00:00.0Z gate: skip or focus added: +test.skip(\nother", annotations: [{ annotation_level: "failure", message: "Process completed with exit code 1." }] })], open).reasons, ["gate: skip or focus added: +test.skip("]);
  // What the two OpenGantry commands print, taken from a run on another repository.
  const T = "2026-12-28T12:00:00.0000000Z ", log = ["cage check: protected paths changed:", "  .github/workflows/a.yml  ci_config (builtin)", "cage check: FAIL: 1 protected path(s) changed (exit 3); review them before merging", "verify: pass    tests (exit 0)", "verify: PROBLEM tests: skip or focus markers were added (0 -> 1: test/a.test.js 0 -> 1)", "verify: FAIL, 1 problem(s)"].map((l) => T + l).join("\n");
  assert.deepEqual(verdict([run("gantry", "failure", { log })], open), { result: "stopped", reasons: [".github/workflows/a.yml  ci_config (builtin)", "verify: PROBLEM tests: skip or focus markers were added (0 -> 1: test/a.test.js 0 -> 1)"] });
  assert.equal(verdict([run("gantry", "failure", { log: `${T}gantry: [GXT_VERIFY_BASE_INVALID] verify: base x does not resolve to a commit` })], open).result, "tool error");
  const early = run("agent-proof / verdict", "failure"), late = run("agent-proof / verdict", "success", { started_at: "2026-12-28T12:10:00Z" });
  assert.equal(newest("agent-proof", [late, early], "2026-12-28T12:05:00Z")[0].conclusion, "success");
  assert.equal(newest("agent-proof", [early], "2026-12-28T12:05:00Z")[0].status, "missing");
});
