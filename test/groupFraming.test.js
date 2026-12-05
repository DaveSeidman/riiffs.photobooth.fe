import assert from "node:assert/strict";
import test from "node:test";
import { groupFramingMix } from "../src/experience/groupFraming.js";

test("group framing keeps the usual half pullback for centered guests", () => {
  assert.equal(groupFramingMix([{ x: .35, width: .08 }, { x: .55, width: .08 }], .35), .5);
});

test("a second face past either side of the preview widens the crop enough to fit it", () => {
  const center = { x: .45, width: .10 };
  const left = groupFramingMix([center, { x: .06, width: .12 }], .35);
  const right = groupFramingMix([center, { x: .82, width: .12 }], .35);
  assert.equal(left, right);
  assert.ok(left > .5);
  const visibleWidth = .35 / (1 - .65 * left);
  assert.ok(.5 - visibleWidth / 2 <= .06);
  assert.equal(groupFramingMix([center, { x: .005, width: .12 }], .35), 1);
});
