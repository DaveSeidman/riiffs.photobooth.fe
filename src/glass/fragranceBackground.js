import { maskContourGLSL } from "./maskContour.js";
// Procedural artwork: no videos, image downloads, or frame-by-frame textures.
export const fragranceBackgroundVertex = `
  varying vec2 vUv;
  void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
`;
export const fragranceBackgroundFragment = `
  uniform sampler2D video;
  uniform sampler2D pulseSky;
  uniform float skyReady;
  uniform vec2 skyUvScale;
  uniform sampler2D blushFluid;
  uniform float fluidReady;
  uniform sampler2D mask;
  uniform float maskReady;
  uniform float personMix;
  uniform float time;
  uniform float pulseMix;
  uniform float waveDirection;
  uniform float waveTilt;
  uniform float waveToPulse;
  uniform float visibleWidth;
  uniform float mirrorSign;
  uniform float threshold;
  uniform float softness;
  uniform float outlineExtent;
  uniform float outlineOffset;
  uniform float clearGap;
  uniform float backgroundOpacity;
  uniform vec2 maskTexel;
  uniform vec2 screenTexel;
  uniform float imageAspect;
  varying vec2 vUv;
  vec3 blush(vec2 p) {
    if (fluidReady > .5) return texture2D(blushFluid,vUv).rgb;
    return vec3(.45,.16,.32);
  }
  vec3 pulse(vec2 p) {
    if (skyReady > .5) return texture2D(pulseSky,(vUv-.5)*skyUvScale+.5).rgb;
    return vec3(.001,.0015,.004);
  }
  ${maskContourGLSL}
  void main() {
    vec3 cameraColor=sRGBTransferEOTF(texture2D(video,vUv)).rgb;
    if(maskReady<.5) { gl_FragColor=vec4(cameraColor,1.); }
    else {
      vec2 uv=vec2(vUv.x,1.-vUv.y);
      // The transparent gap reveals the live camera underneath during development.
      // It begins beyond the neon halo, not beneath the glowing tube.
      vec2 radius=maskTexel*outlineExtent+screenTexel*(outlineOffset+clearGap);
      float windowMask = 0.;
      if (personMix > .005) {
        windowMask = 1.;
        if (texture2D(mask,uv).r < threshold+softness)
          windowMask=smoothstep(threshold-softness,threshold+softness,expandMask(uv,radius));
        windowMask *= personMix;
      }
      vec2 p=(vUv-.5)*vec2(imageAspect,1.)*2.;
      // Evaluate both worlds only during the transition.
      float localMix = pulseMix;
      if (abs(waveDirection) > .5 && pulseMix > .001 && pulseMix < .999) {
        float x = clamp(.5 + (vUv.x - .5) * mirrorSign / visibleWidth, 0., 1.);
        if (waveDirection < 0.) x = 1. - x;
        x = clamp(x + waveTilt * (.5 - vUv.y), 0., 1.);
        float progress = mix(1. - pulseMix, pulseMix, waveToPulse);
        float edge = mix(-.17, 1.17, progress);
        float revealed = 1. - smoothstep(edge - .16, edge + .16, x);
        localMix = mix(1. - revealed, revealed, waveToPulse);
      }
      vec3 artwork;
      if (windowMask > .999) artwork=cameraColor;
      else if (pulseMix < .001) artwork=blush(p);
      else if (pulseMix > .999) artwork=pulse(p);
      else artwork=mix(blush(p),pulse(p),localMix);
      float artworkAlpha=(1.-windowMask)*backgroundOpacity;
      gl_FragColor=vec4(mix(cameraColor,artwork,artworkAlpha),1.);
    }
    #include <colorspace_fragment>
  }
`;
