// Ashima simplex 3D noise (MIT). The de-facto procedural noise primitive;
// everything else here is fbm / domain-warps layered on top.
const SIMPLEX_3D = /* glsl */ `
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float f = 0.0, a = 0.5;
  for (int i = 0; i < 5; i++) {
    f += a * snoise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return f;
}
`;

export const SPHERE_VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

// Gas-giant-style planet: zonal wind bands, storm cells, terminator shading,
// Fresnel-based atmosphere glow.
export const PLANET_FRAGMENT = /* glsl */ `
${SIMPLEX_3D}
varying vec2 vUv;
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;

uniform float uTime;
uniform vec3 uLightPos;
uniform vec3 uColorDeep;
uniform vec3 uColorLight;
uniform vec3 uColorStorm;
uniform vec3 uAtmosphere;

void main() {
  vec3 n = normalize(vPos);
  float lat = asin(clamp(n.y, -1.0, 1.0));

  // Differential rotation: equator spins faster than poles, like a real gas giant.
  float windPhase = uTime * 0.06 * (1.15 - abs(n.y) * 0.55);
  float c = cos(windPhase), s = sin(windPhase);
  vec3 sp = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);

  float big = fbm(sp * 3.2);
  float detail = fbm(sp * 9.5 + vec3(big));
  float storms = smoothstep(0.55, 0.82, fbm(sp * 4.5 + 11.3));

  float bandField = sin(lat * 13.0 + big * 1.9);
  float bands = smoothstep(-0.22, 0.28, bandField);

  vec3 col = mix(uColorDeep, uColorLight, bands);
  col = mix(col, uColorStorm, storms * 0.75);
  col += detail * 0.065;

  // Lighting — wrap diffuse for a soft terminator instead of hard shadow.
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightPos - vWorldPos);
  float wrap = smoothstep(-0.12, 0.85, dot(N, L));
  float ambient = 0.07;
  vec3 lit = col * (ambient + wrap * 0.96);

  // Fresnel atmospheric rim, strongest where the sun lights the limb.
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
  float sunFacing = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  lit += uAtmosphere * fresnel * (0.25 + sunFacing * 0.55);

  gl_FragColor = vec4(lit, 1.0);
}
`;

// Atmosphere shell — rendered back-side additive on a slightly larger sphere.
export const ATMOSPHERE_FRAGMENT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorldPos;

uniform vec3 uColor;
uniform vec3 uLightPos;

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(vNormal);
  // Back-face fresnel — thick near the limb, zero at the front pole.
  float f = 1.0 - max(dot(V, -N), 0.0);
  float atmo = pow(f, 2.4);

  vec3 L = normalize(uLightPos - vWorldPos);
  float sunShade = clamp(dot(-N, L) * 0.5 + 0.5, 0.0, 1.0);

  gl_FragColor = vec4(uColor * atmo * (0.35 + sunShade * 0.85), atmo * 0.85);
}
`;

// Rocky moon: layered fbm for topography, periodic noise bands for crater
// rims, and a mare/basalt darkening term for regional contrast.
export const MOON_FRAGMENT = /* glsl */ `
${SIMPLEX_3D}
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;

uniform vec3 uLightPos;
uniform vec3 uColorLow;
uniform vec3 uColorHigh;
uniform vec3 uColorMare;
uniform float uCraterStrength;
uniform float uSurfaceScale;

void main() {
  vec3 n = normalize(vPos);

  float large   = fbm(n * 2.0 * uSurfaceScale);
  float mid     = fbm(n * 6.0 * uSurfaceScale + vec3(large));
  float small   = fbm(n * 16.0 * uSurfaceScale);
  float micro   = snoise(n * 48.0);

  float height = large * 0.58 + mid * 0.28 + small * 0.12 + micro * 0.04;

  // Crater rims: bands where the gradient of a noise layer stays near zero
  // give concentric-ring-like features when combined with |.|.
  float rim1 = smoothstep(0.18, 0.32, abs(snoise(n * 7.5)));
  float rim2 = smoothstep(0.22, 0.36, abs(snoise(n * 17.0)));
  float craters = (rim1 * 0.55 + rim2 * 0.45) * uCraterStrength;
  height -= craters * 0.5;

  vec3 col = mix(uColorLow, uColorHigh, smoothstep(-0.4, 0.55, height));

  // Mare (darker plains) — biases regions where fbm is high.
  float mare = smoothstep(0.28, 0.48, fbm(n * 3.4));
  col = mix(col, uColorMare, mare * 0.55);

  // Oren-Nayar-ish wrap for rough surfaces; sharper terminator than gas giant.
  vec3 N = normalize(vNormal);
  vec3 L = normalize(uLightPos - vWorldPos);
  float ndl = dot(N, L);
  float lit = smoothstep(-0.08, 0.35, ndl) * 0.97 + 0.06;

  // Faint bluish rim so fully-shadowed sides don't go pitch black.
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.5);
  vec3 shaded = col * lit + vec3(0.04, 0.06, 0.11) * fresnel * 0.22;

  gl_FragColor = vec4(shaded, 1.0);
}
`;

// Sun corona: additive glow with a time-varying halo.
export const SUN_FRAGMENT = /* glsl */ `
${SIMPLEX_3D}
varying vec3 vPos;
varying vec3 vNormal;
varying vec3 vWorldPos;

uniform float uTime;
uniform vec3 uColorCore;
uniform vec3 uColorFlare;

void main() {
  vec3 n = normalize(vPos);
  float swirl = fbm(n * 2.5 + vec3(uTime * 0.06));
  float flare = smoothstep(0.15, 0.55, fbm(n * 6.0 + uTime * 0.3));
  vec3 col = mix(uColorCore, uColorFlare, 0.5 + swirl * 0.5);
  col += vec3(1.0, 0.85, 0.55) * flare * 0.45;
  gl_FragColor = vec4(col, 1.0);
}
`;
