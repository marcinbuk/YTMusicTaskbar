// The GitHub workflows build the program that installs itself on other people's computers. These rules keep a branch
// name, an input or a changed action of somebody else from getting into it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".github", "workflows");
const workflows = fs.readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).map((name) => {
  const lines = fs.readFileSync(path.join(DIR, name), "utf8").split(/\r?\n/);
  return { name, lines, text: lines.join("\n") };
});
const indent = (line) => line.match(/^ */)[0].length;

// The lines that belong to line i, because they are further to the right
function block(lines, i) {
  let end = i + 1;
  while (end < lines.length && (!lines[end].trim() || indent(lines[end]) > indent(lines[i]))) end++;
  return lines.slice(i + 1, end);
}

function jobs({ lines }) {
  return block(lines, lines.indexOf("jobs:"))
    .map((line, i, all) => (/^  [\w-]+:$/.test(line) ? { id: line.trim().slice(0, -1), text: block(all, i).join("\n") } : null))
    .filter(Boolean);
}

test("actions of other people are pinned to a commit, with the version next to it", () => {
  for (const { name, lines } of workflows) {
    for (const line of lines.filter((l) => /^\s*(-\s*)?uses:/.test(l))) {
      assert.match(line, /uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(\.\d+)*$/, `${name}: ${line.trim()}`);
    }
  }
});

test("no text from outside is written into a script", () => {
  let scripts = 0;
  for (const { name, lines } of workflows) {
    lines.forEach((line, i) => {
      if (!/^\s*(-\s*)?run:/.test(line)) return;
      scripts++;
      assert.ok(![line, ...block(lines, i)].some((l) => l.includes("${{")), `${name}: line ${i + 1} has an expression in its script`);
    });
  }
  assert.ok(scripts > 5, "the scripts were found");
});

test("the jobs may only read, and the token does not stay on the disk", () => {
  for (const w of workflows) {
    assert.match(w.text, /^permissions:\n  contents: read\n\n/m, `${w.name}: read-only for the whole file`);
    const checkouts = w.text.match(/uses: actions\/checkout@.*\n(?: +with:\n +persist-credentials: false)?/g);
    for (const checkout of checkouts) assert.match(checkout, /persist-credentials: false/, `${w.name}: checkout`);
    for (const job of jobs(w)) {
      if (job.id !== "publish") assert.doesNotMatch(job.text, /permissions:|: write/, `${w.name}: job ${job.id}`);
    }
  }
});

test("publishing is a job of its own: only main, with an approval, a draft, and nothing from the repository runs", () => {
  const all = jobs(workflows.find((w) => w.name === "release.yml"));
  assert.deepEqual(all.map((j) => j.id), ["build-windows", "publish"]);
  const { text } = all[1];
  assert.match(text, /^    if: inputs\.publish && github\.ref == 'refs\/heads\/main'$/m);
  assert.match(text, /^    environment: release$/m);
  assert.match(text, /^    permissions:\n      contents: write$/m);
  assert.match(text, /gh release create .*--draft/);
  assert.doesNotMatch(text, /checkout|\.ps1 |node |npm /);
});
