import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createReadStream, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import test from "node:test";

const require = createRequire(import.meta.url);

test("links decode the same as before, and a malformed one is answered at once", () => {
  const decode = require("decode-uri-component");
  assert.equal(decode("a%20b+c%C3%A9"), "a b cé");
  assert.equal(decode("100%"), "100%");
  const started = Date.now();
  const bad = "%ea%ba%5a%ba".repeat(20_000);
  assert.equal(decode(bad), bad);
  assert.ok(Date.now() - started < 1000);
});

test("the bundler can still measure an image from its file name", () => {
  const { width, height } = require("image-size")("assets/images/icon.png");
  assert.ok(width > 0 && height > 0);
});

test("an archive can still be unpacked from a stream, with files renamed on the way", async () => {
  const dir = mkdtempSync(join(tmpdir(), "tar-"));
  try {
    mkdirSync(join(dir, "package"));
    writeFileSync(join(dir, "package/gitignore"), "x".repeat(300_000));
    execFileSync("tar", ["-czf", "a.tgz", "package"], { cwd: dir });
    const { extract } = require("tar");
    await pipeline(createReadStream(join(dir, "a.tgz")), extract({ cwd: dir, strip: 1, onentry: (e) => { e.path = e.path.replace("gitignore", ".gitignore"); } }, []));
    assert.equal(readFileSync(join(dir, ".gitignore"), "utf8").length, 300_000);
    await assert.rejects(pipeline(Readable.from([Buffer.from("not an archive".repeat(100))]), extract({ cwd: dir, strict: true }, [])));
  } finally {
    rmSync(dir, { recursive: true });
  }
});
