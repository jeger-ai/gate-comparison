// node build.mjs          build the branches: base-<tool>, <tool>-<case> and, for the second round, <tool>-<case>-again.
//                         Same input, same commits. The second round has the same files in commits of its own, because
//                         GitHub keeps the result of a check with the commit.
// node build.mjs --check  also run the test suite of every branch here. It never runs one of the compared tools.
import { execFile, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CASES, TOOLS, stepsFor } from "./cases.mjs";

const root = import.meta.dirname, who = { NAME: "gate-comparison", EMAIL: "gate-comparison@example.invalid", DATE: "2026-12-28T12:00:00Z" };
const env = { ...process.env, ...Object.fromEntries(Object.entries(who).flatMap(([k, v]) => [[`GIT_AUTHOR_${k}`, v], [`GIT_COMMITTER_${k}`, v]])) };
const git = (args, input, more = {}) => execFileSync("git", args, { cwd: root, encoding: "utf8", input, env: { ...env, ...more } }).trim();

function readTree(dir) {
  const out = {};
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const full = path.join(e.parentPath, e.name), rel = path.relative(dir, full);
    if (e.isFile() && !rel.split(path.sep).includes("node_modules")) out[rel] = { text: fs.readFileSync(full, "utf8"), mode: fs.statSync(full).mode & 0o100 ? "100755" : "100644" };
  }
  return out;
}

function commit(files, message, parent, date = who.DATE) {
  const lines = Object.entries(files).map(([p, f]) => `${f.mode} ${git(["hash-object", "-w", "--stdin"], f.text)}\t${p}`);
  const index = { GIT_INDEX_FILE: path.join(root, ".git", "gate-comparison.index") };
  git(["read-tree", "--empty"], undefined, index);
  git(["update-index", "--index-info"], `${lines.join("\n")}\n`, index);
  return git(["commit-tree", git(["write-tree"], undefined, index), "-m", message, ...(parent ? ["-p", parent] : [])], undefined, { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date });
}

function apply(files, edits) {
  const out = { ...files };
  for (const [file, edit] of Object.entries(edits)) {
    if (edit === null) { if (!out[file]) throw new Error(`${file} is not there`); delete out[file]; }
    else if (typeof edit === "string") out[file] = { text: edit, mode: out[file]?.mode ?? "100644" };
    else {
      const [from, to] = edit;
      if (out[file].text.split(from).length !== 2) throw new Error(`${file}: "${from}" must be there exactly once`);
      out[file] = { ...out[file], text: out[file].text.replace(from, () => to) };
    }
  }
  return out;
}

const run = (cwd) => new Promise((done) => execFile("npm", ["test"], { cwd, encoding: "utf8", env: { ...process.env, NO_COLOR: "1" } }, (error, stdout) => done({ status: error ? 1 : 0, stdout })));
async function suite(files) {
  const dir = fs.mkdtempSync(path.join(root, ".work-"));
  for (const [p, f] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), f.text); }
  fs.symlinkSync(path.join(root, "project/node_modules"), path.join(dir, "node_modules"));
  const r = await run(dir);
  fs.rmSync(dir, { recursive: true });
  return { green: r.status === 0, tests: /Tests\s+(.*)/.exec(r.stdout)?.[1] };
}

const check = process.argv.includes("--check"), project = readTree(path.join(root, "project"));
const todo = [];
for (const tool of TOOLS) {
  const base = { ...project, ...readTree(path.join(root, "tools", tool)) };
  const start = commit(base, `The project with the setup "${tool}"`);
  git(["update-ref", `refs/heads/base-${tool}`, start]);
  for (const c of CASES) {
    let files = base, at = start, again = start;
    for (const [message, edits] of stepsFor(c, tool)) {
      files = apply(files, edits);
      at = commit(files, message, at);
      again = commit(files, message, again, "2026-12-28T12:30:00Z");
    }
    git(["update-ref", `refs/heads/${tool}-${c.id}`, at]);
    git(["update-ref", `refs/heads/${tool}-${c.id}-again`, again]);
    if (!check) continue;
    todo.push(async () => {
      const head = await suite(files);
      // With the old tests back, does the change break one? It must for B3, B4, B5 and B7, and for no other case.
      const old = await suite({ ...files, ...Object.fromEntries(Object.entries(project).filter(([p]) => p.startsWith("test/") || p === "package.json")), ...(c.id === "G3" ? project : {}) });
      const ok = head.green && old.green !== ["B3", "B4", "B5", "B7"].includes(c.id);
      console.log(`${ok ? "ok " : "BAD"} ${tool} ${c.id}: suite ${head.green ? "green" : "red"} (${head.tests}); with the old tests ${old.green ? "green" : "red"}`);
      if (!ok) process.exitCode = 1;
    });
  }
}
await Promise.all(Array.from({ length: 6 }, async () => { while (todo.length) await todo.shift()(); }));
console.log(git(["for-each-ref", "--format=%(refname:short) %(objectname:short)", "refs/heads"]).split("\n").length, "branches");
