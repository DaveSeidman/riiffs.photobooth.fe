export function groupFramingMix(faces, screenToFeed) {
  if (!(screenToFeed > 0 && screenToFeed < 1)) return .5;
  const edge = Math.max(0, ...faces.map(({x, width}) =>
    Math.max(.5 - x, x + width - .5) + .025,
  ));
  const needed = (1 - screenToFeed / Math.max(screenToFeed, 2 * edge)) / (1 - screenToFeed);
  return Math.min(1, Math.max(.5, Math.ceil(needed * 20) / 20));
}
