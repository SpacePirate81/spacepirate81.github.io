import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const noticeText = "Copyright © 2026 Wil Schweitzer. All rights reserved.";

test("NOTICE is the copyright line with © stored as UTF-8 C2 A9", () => {
  const bytes = readFileSync(path.join(root, "NOTICE"));
  const expected = Buffer.from(noticeText, "utf8");
  const signAt = Buffer.from("Copyright ", "utf8").length;

  assert.deepEqual(bytes, expected);
  assert.equal(bytes[signAt], 0xc2);
  assert.equal(bytes[signAt + 1], 0xa9);
  assert.equal(Buffer.from([0xc2, 0xa9]).toString("utf8"), "©");
});

test("package.json is private and UNLICENSED", () => {
  const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));
  assert.equal(pkg.private, true);
  assert.equal(pkg.license, "UNLICENSED");
});
