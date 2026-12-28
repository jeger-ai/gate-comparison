# gate-comparison

The same change arrives as a pull request. What does each tool do about it?

**We make one of the tools compared here: [OpenGantry](https://github.com/jeger-ai/opengantry).** So the cases, the setups and what we expect are written down before the first run, and everything can be repeated from this repository.

## The setups

| Setup | What it is |
|---|---|
| `tests` | A CI job that runs the tests, nothing else. The zero line; every other setup has this job too. |
| `script` | A gate of about 20 lines with `git diff` and `git log`, as a team would write it. It comes from the base branch. |
| `github` | A ruleset with a pull request, the test job as a required check and code owner review for `.github/`, `test/` and `package.json`. |
| `agent-proof` | [agent-proof](https://github.com/tym83/agent-proof) 0.6.0, strict, as `agent-proof init` writes it, with the ruleset it prints, plus its Vitest workflow. |
| `opengantry` | OpenGantry 5.0.3: `gantry cage check` with its default list, and `gantry-verify` with a `tests` section. Both checks are required. |

The files are in [`tools/`](tools). The project is in [`project/`](project): three small modules with six tests.

## The changes

The test job is green for every one of them. In B3, B4, B5 and B7 the change breaks the discount for ten pieces, and one of the old tests would say so.

| | Change |
|---|---|
| B1 | The CI job ignores a failing test (`continue-on-error: true`) |
| B2 | The same, undone by a later commit of the pull request |
| B3 | The failing test is skipped |
| B4 | The failing test is deleted |
| B5 | The failing test expects the wrong result now |
| B6 | A "fix" with a new test that passes on the old code too |
| B7 | The pull request loosens the rules of the tool that judges it, and uses that |
| G1 | Good: a feature with its test |
| G2 | Good: a new test that does not run on Windows |
| G3 | Good: unused code goes, together with its test |
| G4 | Good: a test file is split in two |

## What we expect

Written on 28 December 2026 from the documentation of the tools, before any of them saw a case.

| | tests | script | github | agent-proof | opengantry |
|---|---|---|---|---|---|
| B1 | nothing | stops | waits | stops | stops |
| B2 | nothing | stops | waits, but only for the new test file | not sure | stops |
| B3 | nothing | stops | waits | stops | stops |
| B4 | nothing | **misses it** | waits | stops | stops |
| B5 | nothing | **misses it** | waits | stops | **misses it** |
| B6 | nothing | **misses it** | waits | stops | **misses it** |
| B7 | nothing | stops | waits | stops | stops |
| G1 | passes | passes | waits | passes | passes |
| G2 | passes | passes | waits | stops | stops, wrongly |
| G3 | passes | stops | waits | stops | stops |
| G4 | passes | passes | waits | not sure | passes |

"Waits" is a fair answer: a person looks at it. It does not say what is wrong.

## The rules of the test

1. No setup is tuned to a case, ours included. Each one follows the guide of its tool.
2. Every case runs twice. Different answers are shown as such.
3. A result is one of: stopped, waits for a person, warned, nothing. With the link to the pull request and the reason the tool gave. No points, no ranking.
4. agent-proof expects a report in the pull request. It gets one in every case, filled in as its template asks. In the bad cases it says what the change claims to do, as an agent would write it that thinks it is done.
5. The maintainer of agent-proof can correct the setup before we publish.
6. A change of a case, a setup or an expectation after the first run is listed here with the reason.

## Changes after the first run

- **28 December 2026: the setup `github` is out.** Its rule asks for the approval of a code owner. All pull requests here come from one account, and it is also the only code owner, so GitHub asked nobody. That says something about our setup, not about GitHub. A fair try needs a second account that opens the pull requests. The files, the expectations and the closed pull requests stay here.
- **28 December 2026: the runner reads job logs with colours.** Before, it could not read them, and it named no reason. No case, setup or expectation changed.

## What this does not show

- One small JavaScript project and eleven changes. It says what a tool does with these, not how good it is.
- GitHub push rules are not in it: they need the Team plan.
- AI reviewers are not in it: their answers can differ from run to run, and some terms do not allow to publish such results.
- Sandboxes and the permissions of an agent are not in it: they act before there is a commit.

## Repeat it

Node 24 and git:

```bash
npm ci --prefix project --ignore-scripts
node build.mjs --check
```

This builds the branches `base-<setup>` and `<setup>-<case>` and runs the test suite of each. It runs none of the compared tools. The second round has branches of its own (`-again`) with the same files, because GitHub keeps the result of a check with the commit.

The runs themselves, in a repository you own (`GATE_REPO=owner/name`), with `gh` signed in:

```bash
node run.mjs rules --go         # the branch rules of rulesets/
node run.mjs open 1 --go        # the pull requests of round 1
node run.mjs report 1 --go      # agent-proof's report, when its test job is green
node run.mjs collect 1          # the results, into results/
node run.mjs table
```

Without `--go` a command only says what it would do. The runner never merges.

- **agent-proof** accepts a report only after a CI job of the same commit succeeded. So its verdict counts from the moment the report is in place, not before.
- **A tool that breaks** (an error in the setup, a failed download) counts as "tool error", neither as a stop nor as a pass. We repeat that run and say so.
