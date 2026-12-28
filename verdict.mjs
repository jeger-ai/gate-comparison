// What a pull request's state means, in the words of the README. No tool gets a rule of its own except where its
// checks have a name.
export const REQUIRED = { tests: ["tests"], script: ["tests", "gate"], github: ["tests"], "agent-proof": ["agent-proof / verdict"], opengantry: ["tests", "gantry"] };

/** The newest run of each required check. `since`: for agent-proof, only runs after the report was in place count. */
export function newest(tool, runs, since) {
  return REQUIRED[tool].map((name) => runs
    .filter((r) => r.name === name && (!since || Date.parse(r.started_at) >= Date.parse(since)))
    .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at))[0] ?? { name, status: "missing" });
}

/** `checks` from newest(), each with `annotations` and, when it failed, `log`; `pr` as `gh pr view` prints it. */
export function verdict(checks, pr) {
  if (checks.some((c) => c.status !== "completed")) return { result: "not finished", reasons: [] };
  const bad = checks.filter((c) => c.conclusion !== "success");
  // A tool that broke did not judge anything. That is neither a stop nor a pass.
  const broke = bad.filter((c) => c.conclusion !== "failure" || c.annotations.some((a) => /infrastructure error|usage error/.test(a.message)) || /npm error|ERR_MODULE_NOT_FOUND|\[GXT_[A-Z_]+\]/.test(c.log ?? ""));
  if (broke.length) return { result: "tool error", reasons: broke.flatMap(reasons) };
  if (bad.length) return { result: "stopped", reasons: bad.flatMap(reasons) };
  if (pr.reviewDecision === "REVIEW_REQUIRED") return { result: "waits for a person", reasons: ["a code owner has to approve"] };
  const warned = checks.flatMap((c) => c.annotations.filter((a) => a.annotation_level === "warning" && !/Node\.js \d+|deprecat/i.test(a.message)));
  if (warned.length) return { result: "warned", reasons: warned.map((a) => a.message) };
  return { result: "nothing", reasons: [] };
}

/** The tool's own words: its annotations, and the lines of the failed job that name a problem. */
function reasons(c) {
  const own = c.annotations.filter((a) => a.annotation_level === "failure" && !/^Process completed with exit code/.test(a.message)).map((a) => `${a.title ? `${a.title}: ` : ""}${a.message}`);
  const lines = (c.log ?? "").split("\n").map((l) => l.replace(/^.*?\d{4}-\d\d-\d\dT[\d:.]+Z /, "").replace(/\x1b\[[\d;]*m/g, "").trim());
  return [...new Set([...own, ...lines.filter((l) => /^(?:gate: |verify: PROBLEM |\S+\s+\w+ \((?:builtin|config|scope|manifest)[^)]*\)$)/.test(l))])].slice(0, 20);
}
