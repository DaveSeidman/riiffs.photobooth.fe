// Match wrists to their own shoulders across frames. Requiring a middle
// sample helps reject landmark jumps, and shoulder-relative motion rejects walking.
export function createArmSweepDetector() {
  let history = [], cooldownUntil = 0;
  return (arms, time) => {
    history = history.filter(sample => time - sample.time <= 700);
    history.push({arms, time});
    if (time < cooldownUntil) return 0;
    const matching = (arm, sample) => sample.arms
      .filter(point => point.side === arm.side && Math.hypot(point.shoulderX - arm.shoulderX, point.shoulderY - arm.shoulderY) < .10)
      .sort((a, b) => Math.abs(a.shoulderX-arm.shoulderX)-Math.abs(b.shoulderX-arm.shoulderX))[0];
    for (const arm of arms) {
      for (const start of history) {
        if (time - start.time < 220) continue;
        const first = matching(arm, start);
        if (!first) continue;
        const dx = arm.x - first.x;
        if (Math.abs(dx) < .24 || Math.abs(arm.y-first.y) > .19 ||
            Math.abs(dx-(arm.shoulderX-first.shoulderX)) < .20) continue;
        const direction = Math.sign(dx);
        const hasMiddle = history.some(sample => {
          if (sample.time <= start.time || sample.time >= time) return false;
          const middle = matching(arm, sample);
          if (!middle) return false;
          const distance = (middle.x-first.x)*direction;
          return distance > .05 && distance < Math.abs(dx)-.05;
        });
        if (!hasMiddle) continue;
        history = [];
        cooldownUntil = time + 1600;
        const verticalTravel = arm.y - first.y;
        const tilt = Math.abs(verticalTravel) < .025
          ? .065 * direction
          : Math.sign(verticalTravel) * Math.min(.14, Math.abs(verticalTravel) * 1.3);
        return {direction, tilt};
      }
    }
    return 0;
  };
}
