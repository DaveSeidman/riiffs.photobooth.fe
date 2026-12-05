export function shadeBottleLiquid(material, blush, campaign = false) {
  if (blush) {
    material.roughness = .07;
    material.clearcoat = .045;
    material.clearcoatRoughness = .38;
    material.envMapIntensity = .77;
  } else {
    material.roughness = Math.max(0, material.roughness - .025);
    material.envMapIntensity = .84;
  }
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 vBottleLiquidPosition;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nvBottleLiquidPosition = transformed;',
    );
    shader.fragmentShader = `
      varying vec3 vBottleLiquidPosition;
      vec3 bottleCellHash(vec3 p) {
        p = fract(p * vec3(.1031, .1030, .0973));
        p += dot(p, p.yxz + 33.33);
        return fract((p.xxy + p.yxx) * p.zyx);
      }
      vec2 bottleFleck(vec3 p, float size, float density) {
        vec3 seed = bottleCellHash(floor(p));
        vec3 center = .25 + seed * .5;
        float radius = size * mix(.64, 1.23, seed.y * seed.y);
        vec3 delta = fract(p) - center;
        delta.y *= mix(.64, 1.32, seed.z);
        float distanceToCenter = length(delta);
        float pixelSize = clamp(length(fwidth(p)) * .4, .01, .61);
        float coverage = 1. - smoothstep(max(0., radius - pixelSize), radius + pixelSize, distanceToCenter);
        // Keep a soft contribution when the speck spans less than one pixel.
        coverage *= radius / (radius + pixelSize);
        coverage *= step(seed.x, density);
        float bright = smoothstep(.12, .38, seed.z);
        return coverage * vec2(bright * mix(.62, 1., seed.y), 1. - bright);
      }
    ` + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 p = vBottleLiquidPosition;
      ${blush ? `float pearlescence = .5 + .5 * sin(4.9 * p.y + 2.4 * p.x - 2. * p.z);
      float angle = 1. - abs(dot(normal, normalize(vViewPosition)));
      vec3 tint = mix(vec3(1.19, .56, .32), vec3(.76, .42, 1.23), pearlescence);
      outgoingLight += diffuseColor.rgb * tint * (.21 + .25 * angle * angle);
      ${campaign ? `// Warm coral across the fill, with a raspberry undertone at grazing angles.
      outgoingLight *= mix(vec3(1.25, 2.1, .53), vec3(1.12, 1.4, .69), angle);
      outgoingLight += vec3(.038, .013, .007) * (1. - angle);` : ""}
      // Suspended flecks collect in loose patches, with finer dust between them.
      float fleckDensity = .5 + .5 * sin(p.y * 8. + p.x * 5. + sin(p.z * 7.));
      vec2 dust = bottleFleck(p * 44., .205, .48 + .42 * fleckDensity);
      vec2 flakes = bottleFleck(p * 23. + vec3(4.3, 8.7, 2.2), .235, .38 + .32 * fleckDensity);
      float glint = .72 + .28 * pow(max(0., dot(normal, normalize(vec3(-.4, .7, .6)))), 4.);
      outgoingLight *= 1. - .35 * clamp(dust.y + flakes.y, 0., 1.);
      outgoingLight += vec3(1., .78, .49) * glint * (dust.x * 2.2 + flakes.x * 3.1);` : `
      // Fine champagne pinpoints with a few brighter silver flecks.
      float density = .5 + .5 * sin(p.y * 7. + p.x * 4. + sin(p.z * 5.));
      vec2 dust = bottleFleck(p * 58., .115, .48 + .25 * density);
      vec2 flakes = bottleFleck(p * 34. + vec3(3.1, 4.7, 6.2), .135, .22 + .24 * density);
      float glint = .72 + .28 * max(0., dot(normal, normalize(vec3(-.4, .7, .6))));
      outgoingLight += glint * (vec3(1., .81, .52) * dust.x * 2.5
        + vec3(.84, .91, 1.) * flakes.x * 3.6);`}
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => blush ? (campaign ? 'blush-campaign-coral' : 'blush-liquid-flecks-v3') : 'pulse-liquid-flecks';
}
