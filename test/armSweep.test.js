import test from 'node:test';
import assert from 'node:assert/strict';
import { createArmSweepDetector } from '../src/experience/armSweep.js';
import { createFragranceCycle, advanceFragranceCycle } from '../src/glass/fragranceCycle.js';

const arm = (x, shoulderX = .5) => ({side:15,x,y:.45,shoulderX,shoulderY:.46});

test('a broad tracked sweep reports its direction but walking and landmark jumps do not', () => {
  for (const direction of [-1, 1]) {
    const detect = createArmSweepDetector();
    assert.equal(detect([arm(.5-direction*.16)], 0), 0);
    assert.equal(detect([arm(.5)], 160), 0);
    assert.deepEqual(detect([arm(.5+direction*.16)], 320), {direction, tilt:.065*direction});
    assert.equal(detect([arm(.5-direction*.16)], 480), 0);
  }
  const jump = createArmSweepDetector();
  jump([arm(.32)], 0);
  assert.equal(jump([arm(.68)], 320), 0);
  const walk = createArmSweepDetector();
  walk([arm(.32,.32)], 0);
  walk([arm(.50,.50)], 160);
  assert.equal(walk([arm(.68,.68)], 320), 0);
});

test('a wave starts the opposite mode immediately and resets the automatic deadline', () => {
  for (const [from, to] of [['pulse', 'blush'], ['blush', 'pulse']]) {
    for (const waveDirection of [-1, 1]) {
      const cycle = createFragranceCycle(from);
      advanceFragranceCycle(cycle, 5, {rear:0});
      advanceFragranceCycle(cycle, 0, {rear:0,waveDirection,waveTilt:.1});
      assert.equal(cycle.to, to);
      assert.equal(cycle.waveDirection, waveDirection);
      assert.equal(cycle.waveTilt, .1);
      advanceFragranceCycle(cycle, .82);
      assert.equal(cycle.current, to);
      assert.equal(cycle.elapsed, 0);
      advanceFragranceCycle(cycle, 30, {rear:1});
      assert.equal(cycle.to, from);
      assert.equal(cycle.waveDirection, 0);
    }
  }
});
