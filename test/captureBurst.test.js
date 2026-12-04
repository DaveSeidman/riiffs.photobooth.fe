import { test } from "node:test";
import assert from "node:assert/strict";
import { isBetterBurstFrame } from "../src/experience/captureBurst.js";

test("burst prefers keeping the group, then improving its least sharp face", () => {
  const first = { faceCount: 2, sharpness: 20 };
  assert.equal(isBetterBurstFrame({ faceCount: 1, sharpness: 95 }, first), false);
  assert.equal(isBetterBurstFrame({ faceCount: 2, sharpness: 25 }, first), true);
  assert.equal(isBetterBurstFrame({ faceCount: 3, sharpness: 10 }, first), true);
  assert.equal(isBetterBurstFrame({ faceCount: 0, sharpness: 95 }, { faceCount: 0, sharpness: 0 }), false);
});
