import assert from "node:assert/strict";
import test from "node:test";
import { groupFramingMix } from "../src/experience/groupFraming.js";

test("group framing uses a quarter pullback for centered guests", () => {
  assert.equal(groupFramingMix([{ x: .35, width: .08 }, { x: .55, width: .08 }], .35), .25);
});

test("a second face past either side widens the crop within the pullback cap", () => {
  const center = { x: .45, width: .10 };
  const left = groupFramingMix([center, { x: .06, width: .12 }], .35);
  const right = groupFramingMix([center, { x: .82, width: .12 }], .35);
  assert.equal(left, right);
  assert.ok(left > .25);
  assert.equal(groupFramingMix([center, { x: .005, width: .12 }], .35), .5);
});
