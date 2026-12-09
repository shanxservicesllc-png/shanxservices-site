// GLSL for the procedural orb. All original code (no third-party noise snippet):
// the plasma uses a small hash-based value noise.

export const fresnelVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

export const shellFrag = /* glsl */ `
uniform vec3 uDeep;
uniform vec3 uLight;
uniform vec3 uHurt;
uniform float uPulse;
uniform float uDamage;
uniform float uSide; // -1 back face pass, +1 front face pass
varying vec3 vN;
varying vec3 vV;
void main(){
  vec3 N = normalize(vN) * uSide;
  vec3 V = normalize(vV);
  float ndv = abs(dot(N, V));
  float f = pow(1.0 - ndv, 2.5);
  vec3 col = mix(uDeep, uLight, f) * (0.35 + 1.4 * f) + uPulse * 0.8 * uLight * f;
  col = mix(col, uHurt * (0.4 + 1.6 * f), uDamage);
  // fake specular from the warm key light (upper left, toward viewer)
  vec3 L = normalize(vec3(-0.5, 0.7, 0.6));
  float spec = pow(max(dot(reflect(-L, N), V), 0.0), 80.0) * 1.4 * step(0.0, uSide);
  float spec2 = pow(max(dot(reflect(-normalize(vec3(0.6,-0.2,0.5)), N), V), 0.0), 30.0) * 0.25 * step(0.0, uSide);
  col += vec3(1.0, 0.92, 0.75) * spec + vec3(0.5,1.0,0.8) * spec2;
  float a = (0.06 + 0.70 * f) * (uSide < 0.0 ? 0.55 : 1.0) + spec;
  gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
}`;

export const plasmaVert = /* glsl */ `
varying vec3 vPos;
varying vec3 vN;
varying vec3 vV;
void main(){
  vPos = position;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

export const plasmaFrag = /* glsl */ `
uniform float uTime;
uniform float uCharge;
uniform float uDamage;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uHurt;
varying vec3 vPos;
varying vec3 vN;
varying vec3 vV;
float hash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x){
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z) * 2.0 - 1.0;
}
void main(){
  vec3 p = vPos * 2.4 + vec3(0.0, uTime * 0.45, uTime * 0.25);
  float n = 0.6 * vnoise(p);
#if OCTAVES > 1
  n += 0.3 * vnoise(p * 2.03 + 7.1 - vec3(uTime * 0.3));
#endif
#if OCTAVES > 2
  n += 0.15 * vnoise(p * 4.01 + 3.3);
#endif
  float fil = smoothstep(0.28, 0.0, abs(n));
  float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
  float I = (0.16 + 0.75 * uCharge) * (fil * 0.9 + rim * 0.3) + 0.03;
  vec3 col = mix(uA, uB, fil * fil * 0.6);
  col = mix(col, uHurt, uDamage * 0.8);
  gl_FragColor = vec4(col * I, I);
}`;

export const channelVert = /* glsl */ `
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main(){
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

// Emerald energy flowing along the gold band (13 pulses around the loop).
export const channelFrag = /* glsl */ `
uniform float uTime;
uniform float uCharge;
varying vec2 vUv;
varying vec3 vN;
varying vec3 vV;
void main(){
  float flow = fract(vUv.x * 13.0 - uTime * (0.35 + 1.2 * uCharge));
  float g = smoothstep(0.0, 0.12, flow) * smoothstep(0.55, 0.12, flow);
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float band = smoothstep(0.25, 0.9, facing);           // glow on the face toward the viewer
  vec3 c = mix(vec3(0.07, 0.95, 0.55), vec3(1.0, 0.86, 0.45), g * 0.6);
  float I = band * (0.35 + 1.5 * g) * (0.45 + 0.9 * uCharge);
  gl_FragColor = vec4(c * I, I);
}`;

export const arcVert = /* glsl */ `
attribute float aAlpha;
varying vec2 vUv;
varying float vAlpha;
void main(){
  vUv = uv;
  vAlpha = aAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

export const arcFrag = /* glsl */ `
uniform vec3 uCore;
uniform vec3 uGlow;
uniform float uMax;
varying vec2 vUv;
varying float vAlpha;
void main(){
  float d = abs(vUv.y * 2.0 - 1.0);
  float core = smoothstep(0.35, 0.0, d);
  float glow = smoothstep(1.0, 0.0, d);
  vec3 c = uCore * core * 2.2 + uGlow * glow * 0.9;
  float a = vAlpha * min(uMax, 1.0);
  gl_FragColor = vec4(c * a, a);
}`;
