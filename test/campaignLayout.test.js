import test from 'node:test';
import assert from 'node:assert/strict';
import {campaignArtwork} from '../src/experience/campaignLayout.js';

test('the shared layout anchors the bottle and copy to the left', () => {
  const {align, title, bottle} = campaignArtwork;
  assert.equal(align, 'left');
  assert.ok(title.x < .1);
  assert.ok(bottle.x + bottle.width < .5);
  assert.ok(title.y + title.height < bottle.y);
});
