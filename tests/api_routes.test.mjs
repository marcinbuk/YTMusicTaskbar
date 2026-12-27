// Every YouTube Music route that our programs call must exist: in the app itself or in our patches.
// The installer once asked for "show-win" instead of "show-window", so the sign-in window never opened for new users.
//   node --test tests/api_routes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");

// Routes that Pear Desktop 3.12 has without our patches
const APP_ROUTES = [
  "dislike", "fullscreen", "go-back", "go-forward", "like", "like-state", "next", "pause", "play", "previous", "queue", "queue-info",
  "repeat-mode", "search", "seek-to", "shuffle", "song", "song-info", "switch-repeat", "toggle-mute", "toggle-play", "volume", "ws",
];

test("web pages cannot use the routes that we add to YouTube Music", async () => {
  const added = JSON.parse(read("bridge", "pear_asar_patches.json")).files.find((f) => f.id === "api-server").edits.map((e) => e.replace).join("\n");
  const [before, rest] = added.split('this.app.use("/api/v1/*", ');
  assert.doesNotMatch(before, /this\.app\.\w+\("/, "the guard only covers the routes after it");
  assert.ok((rest.match(/this\.app\.\w+\("\/api\/v1\/[\w-]+"/g) || []).length > 10);
  const guard = vm.runInNewContext(rest.slice(0, rest.indexOf('), this.app.get("/api/v1/win-state"')));

  const passes = async (headers) => {
    let passed = false;
    const answer = await guard({ req: { header: (name) => headers[name] }, json: (body, status) => status }, async () => { passed = true; });
    assert.equal(answer, passed ? undefined : 403);
    return passed;
  };
  assert.equal(await passes({ host: "127.0.0.1:26538" }), true);
  assert.equal(await passes({ host: "localhost:26538" }), true);
  assert.equal(await passes({ host: "attacker.example:26538" }), false, "DNS rebinding");
  assert.equal(await passes({ host: "127.0.0.1.attacker.example:26538" }), false);
  assert.equal(await passes({}), false);
  assert.equal(await passes({ host: "127.0.0.1:26538", origin: "null" }), false);
  assert.equal(await passes({ host: "127.0.0.1:26538", "sec-fetch-site": "cross-site" }), false, "a picture or a form in a page");
});

test("no program calls a YouTube Music route that does not exist", () => {
  const patches = JSON.parse(read("bridge", "pear_asar_patches.json"));
  const patched = patches.files.flatMap((f) => f.edits).flatMap((e) => [...e.replace.matchAll(/this\.app\.\w+\("\/api\/v1\/([\w-]+)"/g)].map((m) => m[1]));
  assert.ok(patched.length > 10, "the routes were not found in the patches");
  const known = new Set([...APP_ROUTES, ...patched]);

  const programs = [["bridge", /\.(mjs|ps1|cmd|vbs)$/], ["installer", /\.(ps1|iss)$/], ["plugins/src", /\.c$/], ["extension/ytmusic-taskbar-bridge", /\.js$/]]
    .flatMap(([dir, type]) => fs.readdirSync(path.join(root, dir)).filter((f) => type.test(f)).map((f) => `${dir}/${f}`));
  const calls = programs.flatMap((file) => [...read(file).matchAll(/\/api\/v1\/([a-z][\w-]*)/g)].map((m) => ({ file, route: m[1] })));
  assert.ok(calls.length > 30, "the calls were not found");
  assert.deepEqual(calls.filter((c) => !known.has(c.route)), []);
});