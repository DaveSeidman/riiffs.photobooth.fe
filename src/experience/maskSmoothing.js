export function blendMask(current, target, output, dt, smoothingMs = 160) {
  const slow = 1-Math.exp(-dt/Math.max(1,smoothingMs));
  const fast = 1-Math.exp(-dt/55);
  for(let i=0;i<current.length;i++) {
    const difference=target[i]-current[i];
    const motion=Math.min(1,Math.max(0,(Math.abs(difference)-35)/100));
    current[i]+=difference*(slow+(fast-slow)*motion);
    output[i]=Math.round(current[i]);
  }
}
