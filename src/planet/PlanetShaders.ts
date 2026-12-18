import * as THREE from 'three';

const NOISE_GLSL = /* glsl */ `
float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);

  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float fbm(vec3 p) {
  float value = 0.0;
  float amp = 0.52;
  float freq = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amp * noise3D(p * freq);
    freq *= 2.08;
    amp *= 0.48;
  }
  return value;
}

float ridgedFbm(vec3 p) {
  float value = 0.0;
  float amp = 0.54;
  float freq = 1.0;
  for (int i = 0; i < 3; i++) {
    float n = 1.0 - abs(noise3D(p * freq) * 2.0 - 1.0);
    value += amp * (n * n);
    freq *= 2.15;
    amp *= 0.46;
  }
  return value;
}
`;

/**
 * Planet shader type indices:
 * 0 = Terrestrial (oceans + continents + polar ice)
 * 1 = Cryo Ice World
 * 2 = Desert / Canyon World
 * 3 = Cratered Moon / Barren Rock
 * 4 = Banded Gas Giant (Jupiter/Saturn atmospheric vortices)
 * 5 = Ice Giant (Neptune/Uranus deep methane bands & cirrus)
 * 6 = Volcanic Lava World (self-illuminated glowing magma fissures)
 * 7 = Exotic Alien World (iridescent teal-violet biome)
 */
export interface PlanetShaderOptions {
  planetType: number;
  seed: number;
  sunDirection: THREE.Vector3;
  atmoColor: THREE.Color;
  atmoStrength: number;
  primaryColor?: THREE.Color;
  secondaryColor?: THREE.Color;
}

/**
 * Photorealistic procedural planetary surface shader with 8 distinct planet biomes,
 * relief bump mapping, oceanic sun glint, banded gas vortex dynamics, volcanic night-side lava,
 * and Rayleigh atmospheric Fresnel scattering.
 */
export function createPlanetSurfaceMaterial(opts: PlanetShaderOptions): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSunDir: { value: opts.sunDirection.clone().normalize() },
      uPlanetType: { value: opts.planetType },
      uSeed: { value: opts.seed },
      uTime: { value: 0 },
      uAtmoColor: { value: opts.atmoColor.clone() },
      uAtmoStrength: { value: opts.atmoStrength },
      uPrimaryColor: { value: (opts.primaryColor ?? new THREE.Color(0xc78f58)).clone() },
      uSecondaryColor: { value: (opts.secondaryColor ?? new THREE.Color(0x7c4e2e)).clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;
      varying vec3 vObjPos;

      void main() {
        vObjPos = normalize(position);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vPosWorld = worldPos.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uPlanetType;
      uniform float uSeed;
      uniform float uTime;
      uniform vec3 uAtmoColor;
      uniform float uAtmoStrength;
      uniform vec3 uPrimaryColor;
      uniform vec3 uSecondaryColor;

      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;
      varying vec3 vObjPos;

      ${NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vPosWorld);
        vec3 L = normalize(uSunDir);

        vec3 p = vObjPos * 3.1 + vec3(uSeed, uSeed * 1.7, -uSeed * 0.9);
        float elev = fbm(p);
        float detail = fbm(p * 4.6 + vec3(4.2));
        float ridges = ridgedFbm(p * 2.9);
        float lat = abs(vObjPos.y);

        vec3 albedo = vec3(0.4);
        vec3 emissive = vec3(0.0);
        float roughness = 0.85;
        float oceanMask = 0.0;

        if (uPlanetType < 0.5) {
          // 0: TERRESTRIAL — oceans with sun glint, vegetated/rocky continents, snow caps
          float seaLevel = 0.49;
          if (elev < seaLevel) {
            float depth = clamp((seaLevel - elev) / 0.28, 0.0, 1.0);
            vec3 shallowOcean = mix(vec3(0.05, 0.25, 0.38), uPrimaryColor * 0.55, 0.25);
            vec3 deepOcean = vec3(0.012, 0.048, 0.125);
            albedo = mix(shallowOcean, deepOcean, depth);
            roughness = 0.20;
            oceanMask = 1.0;
          } else {
            float landH = clamp((elev - seaLevel) / 0.42, 0.0, 1.0);
            vec3 coastSand = vec3(0.42, 0.38, 0.29);
            vec3 temperate = mix(vec3(0.14, 0.24, 0.13), uPrimaryColor * 0.42, 0.3);
            vec3 highlandRock = vec3(0.30, 0.27, 0.25);
            vec3 snowPeak = vec3(0.84, 0.87, 0.90);

            albedo = mix(coastSand, temperate, smoothstep(0.02, 0.20, landH));
            albedo = mix(albedo, highlandRock, smoothstep(0.35, 0.66, landH + ridges * 0.22));
            albedo = mix(albedo, snowPeak, smoothstep(0.72, 0.90, landH + ridges * 0.28));
            albedo *= 0.82 + 0.36 * detail;
            roughness = 0.86;
          }
          float iceFactor = smoothstep(0.74, 0.88, lat + (elev - 0.5) * 0.18);
          albedo = mix(albedo, vec3(0.85, 0.89, 0.93), iceFactor);
          roughness = mix(roughness, 0.52, iceFactor);
          oceanMask *= (1.0 - iceFactor);
        } else if (uPlanetType < 1.5) {
          // 1: CRYO ICE WORLD — fractured glacial plains & glowing cyan cryovolcanic fissures
          vec3 cryoDeep = vec3(0.24, 0.42, 0.56);
          vec3 frostMid = vec3(0.64, 0.75, 0.84);
          vec3 snowBright = vec3(0.88, 0.92, 0.97);
          float crack = smoothstep(0.58, 0.88, ridges);
          albedo = mix(cryoDeep, frostMid, smoothstep(0.25, 0.65, elev));
          albedo = mix(albedo, snowBright, smoothstep(0.55, 0.84, detail));
          albedo = mix(albedo, vec3(0.11, 0.24, 0.36), crack * 0.70);
          roughness = mix(0.26, 0.62, detail);
          oceanMask = 0.25;
        } else if (uPlanetType < 2.5) {
          // 2: DESERT WORLD — wind-swept ochre dunes, canyons & basalt mesas
          float strata = sin((elev * 14.0 + vObjPos.y * 9.0) + detail * 2.5) * 0.5 + 0.5;
          vec3 darkBasalt = vec3(0.20, 0.12, 0.09);
          vec3 ochreSand = uPrimaryColor;
          vec3 rustDune = uSecondaryColor;
          albedo = mix(rustDune, ochreSand, smoothstep(0.30, 0.72, elev));
          albedo = mix(albedo, darkBasalt, smoothstep(0.58, 0.88, ridges) * 0.68);
          albedo *= 0.84 + 0.26 * strata;
          roughness = 0.90;
        } else if (uPlanetType < 3.5) {
          // 3: CRATERED MOON / BARREN ROCK — dark basaltic maria & cratered regolith
          vec3 mareDark = uSecondaryColor * 0.55;
          vec3 highland = uPrimaryColor;
          float craters = smoothstep(0.42, 0.52, ridges) - smoothstep(0.52, 0.66, ridges);
          albedo = mix(mareDark, highland, smoothstep(0.38, 0.68, elev));
          albedo *= 0.78 + 0.42 * detail;
          albedo = mix(albedo, highland * 1.25, clamp(craters * 0.7, 0.0, 0.6));
          roughness = 0.95;
        } else if (uPlanetType < 4.5) {
          // 4: BANDED GAS GIANT (Jupiter / Saturn style)
          float latSigned = vObjPos.y;
          float warp = fbm(vec3(vObjPos.x * 2.5, latSigned * 5.0, vObjPos.z * 2.5) + vec3(uTime * 0.015, 0.0, uSeed));
          float bandFreq = latSigned * 18.0 + warp * 2.6 + sin(latSigned * 9.0) * 0.8;
          float zone = sin(bandFreq) * 0.5 + 0.5;
          float fineShear = fbm(vec3(vObjPos.x * 7.0 + uTime * 0.02, latSigned * 14.0, vObjPos.z * 7.0) + vec3(uSeed));

          vec3 creamZone = mix(uPrimaryColor, vec3(0.92, 0.87, 0.78), 0.35);
          vec3 amberBelt = uSecondaryColor;
          vec3 stormTint = mix(uSecondaryColor * 0.85, vec3(0.84, 0.36, 0.22), 0.45);

          albedo = mix(amberBelt, creamZone, smoothstep(0.22, 0.78, zone));
          albedo = mix(albedo, creamZone * 1.08, fineShear * 0.32);

          // Oval Great Storm eye near southern mid-latitudes
          vec3 stormCenter = normalize(vec3(0.45, -0.32, 0.83));
          vec3 deltaS = vObjPos - stormCenter;
          float stormDist = length(vec3(deltaS.x * 1.0, deltaS.y * 1.9, deltaS.z * 1.0));
          float stormMask = 1.0 - smoothstep(0.06, 0.16, stormDist);
          albedo = mix(albedo, stormTint, stormMask * (0.72 + 0.28 * sin(stormDist * 95.0)));

          roughness = 0.72;
          oceanMask = 0.0;
        } else if (uPlanetType < 5.5) {
          // 5: ICE GIANT (Neptune / Uranus style) — deep cobalt/cyan zonal winds & bright methane cirrus
          float warp = fbm(p * 1.8 + vec3(uTime * 0.012, 0.0, 0.0));
          float bands = sin(vObjPos.y * 14.0 + warp * 2.2) * 0.5 + 0.5;
          float cirrus = smoothstep(0.66, 0.84, fbm(vec3(vObjPos.x * 9.0 + warp, vObjPos.y * 20.0, vObjPos.z * 9.0)));

          albedo = mix(uSecondaryColor, uPrimaryColor, smoothstep(0.2, 0.8, bands));
          albedo = mix(albedo, vec3(0.82, 0.94, 1.0), cirrus * 0.65);
          roughness = 0.48;
          oceanMask = 0.18;
        } else if (uPlanetType < 6.5) {
          // 6: VOLCANIC LAVA WORLD — charred basalt crust with glowing night-visible molten fissures
          float lavaChannel = pow(smoothstep(0.64, 0.92, ridges), 1.4);
          float pulse = 0.85 + 0.15 * sin(uTime * 1.8 + ridges * 12.0);
          albedo = mix(vec3(0.09, 0.08, 0.09), vec3(0.22, 0.14, 0.12), smoothstep(0.3, 0.75, elev));
          albedo *= 0.80 + 0.35 * detail;
          vec3 magmaCol = mix(vec3(0.95, 0.24, 0.03), vec3(1.0, 0.82, 0.28), smoothstep(0.75, 0.96, ridges));
          emissive = magmaCol * lavaChannel * 1.65 * pulse;
          roughness = 0.92;
        } else {
          // 7: EXOTIC ALIEN WORLD — iridescent violet-teal seas & emerald crystalline continents
          float seaLevel = 0.48;
          if (elev < seaLevel) {
            float depth = clamp((seaLevel - elev) / 0.26, 0.0, 1.0);
            albedo = mix(uSecondaryColor, vec3(0.04, 0.07, 0.18), depth);
            roughness = 0.18;
            oceanMask = 1.0;
          } else {
            float landH = clamp((elev - seaLevel) / 0.40, 0.0, 1.0);
            albedo = mix(uPrimaryColor, vec3(0.55, 0.32, 0.82), smoothstep(0.35, 0.85, landH + ridges * 0.2));
            albedo *= 0.85 + 0.32 * detail;
            float bioGlow = smoothstep(0.66, 0.86, detail) * smoothstep(0.1, 0.5, landH);
            emissive = vec3(0.12, 0.75, 0.58) * bioGlow * 0.42;
            roughness = 0.75;
          }
        }

        // Fast micro-normal bump (gas & ice giants stay cloud-smooth)
        float isGas = step(3.5, uPlanetType) * step(uPlanetType, 5.5);
        float eps = 0.015;
        vec3 bp = p * 2.4;
        float h0 = noise3D(bp);
        float hx = noise3D(bp + vec3(eps, 0.0, 0.0));
        float hy = noise3D(bp + vec3(0.0, eps, 0.0));
        vec3 bump = vec3(h0 - hx, h0 - hy, 0.0) * (1.0 - oceanMask) * (1.0 - isGas) * 2.3;
        vec3 perturbedN = normalize(N + bump);

        float NdotL = dot(perturbedN, L);
        float diffuse = smoothstep(-0.08, 0.95, NdotL);
        float limbLight = max(0.0, dot(N, L));

        vec3 H = normalize(L + V);
        float specPower = mix(16.0, 92.0, 1.0 - roughness);
        float spec = pow(max(dot(perturbedN, H), 0.0), specPower) * (oceanMask * 0.72 + (1.0 - roughness) * 0.20);

        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.4);
        float sunSide = smoothstep(-0.22, 0.45, dot(N, L));
        vec3 atmoScatter = uAtmoColor * fresnel * sunSide * uAtmoStrength;

        float terminator = exp(-pow(dot(N, L) * 5.2, 2.0)) * uAtmoStrength;
        vec3 twilight = mix(vec3(0.75, 0.36, 0.18), uAtmoColor, 0.3) * terminator * 0.16;

        vec3 ambient = albedo * vec3(0.016, 0.022, 0.036);
        vec3 lit = albedo * (diffuse * 1.28) + vec3(1.0, 0.97, 0.92) * spec * limbLight;
        vec3 finalColor = ambient + lit + atmoScatter + twilight + emissive;

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

/**
 * Translucent drifting cloud deck shader for atmospheric planets.
 */
export function createCloudLayerMaterial(
  sunDirection: THREE.Vector3,
  tintColor = new THREE.Color(0xf4f8ff)
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uTime: { value: 0 },
      uOpacityScale: { value: 1.0 },
      uTint: { value: tintColor.clone() },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vObjPos;
      void main() {
        vObjPos = normalize(position);
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uOpacityScale;
      uniform vec3 uTint;
      varying vec3 vNormalWorld;
      varying vec3 vObjPos;

      ${NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 p = vObjPos * 4.2 + vec3(uTime * 0.008, 0.0, -uTime * 0.005);
        float warp = fbm(p * 1.4);
        float clouds = fbm(p + vec3(warp * 1.2));
        float alpha = smoothstep(0.49, 0.78, clouds) * 0.68 * uOpacityScale;
        if (alpha < 0.01) discard;

        float NdotL = smoothstep(-0.14, 0.65, dot(N, normalize(uSunDir)));
        vec3 col = mix(vec3(0.02, 0.03, 0.05), uTint, NdotL);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Physically-inspired Rayleigh/Mie outer atmospheric halo shell.
 */
export function createAtmosphereHaloMaterial(
  sunDirection: THREE.Vector3,
  color: THREE.Color,
  intensity = 1.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uColor: { value: color.clone() },
      uIntensity: { value: intensity },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosWorld = wp.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vPosWorld);
        float rim = pow(clamp(0.68 - dot(-N, V), 0.0, 1.0), 3.6);
        float sunMask = smoothstep(-0.35, 0.55, dot(N, normalize(uSunDir)));
        float alpha = rim * sunMask * uIntensity;
        gl_FragColor = vec4(uColor * (1.25 + rim * 0.6), alpha);
      }
    `,
  });
}

/**
 * Multi-band planetary ring shader with concentric gaps and analytic planet shadow.
 */
export function createPlanetaryRingMaterial(
  sunDirection: THREE.Vector3,
  innerRadius: number,
  outerRadius: number,
  planetRadius: number,
  ringTintHex = 0xa9bac9
): THREE.ShaderMaterial {
  const tint = new THREE.Color(ringTintHex);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uSunDir: { value: sunDirection.clone().normalize() },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
      uPlanetRadius: { value: planetRadius },
      uPlanetCenter: { value: new THREE.Vector3() },
      uRingTint: { value: tint },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      void main() {
        vLocalPos = position;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uPlanetRadius;
      uniform vec3 uPlanetCenter;
      uniform vec3 uRingTint;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        float r = length(vLocalPos.xy);
        float t = clamp((r - uInnerRadius) / (uOuterRadius - uInnerRadius), 0.0, 1.0);

        float fineBands = 0.55 + 0.25 * sin(t * 95.0) + 0.15 * cos(t * 210.0) + 0.10 * sin(t * 42.0);
        float cassiniGap = 1.0 - smoothstep(0.56, 0.60, t) * (1.0 - smoothstep(0.64, 0.68, t)) * 0.88;
        float edgeFade = smoothstep(0.0, 0.08, t) * (1.0 - smoothstep(0.88, 1.0, t));

        float alpha = clamp(fineBands * cassiniGap * edgeFade * 0.78, 0.0, 0.86);
        if (alpha < 0.015) discard;

        vec3 iceTint = mix(uRingTint * 0.72, uRingTint * 1.15, sin(t * 24.0) * 0.5 + 0.5);

        vec3 toRing = vWorldPos - uPlanetCenter;
        vec3 L = normalize(uSunDir);
        float proj = dot(toRing, L);
        float shadow = 1.0;
        if (proj < 0.0) {
          float perpDist = length(toRing - L * proj);
          shadow = smoothstep(uPlanetRadius * 0.96, uPlanetRadius * 1.04, perpDist);
        }

        vec3 col = iceTint * mix(0.07, 1.2, shadow);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

/**
 * Animated stellar photosphere shader parameterized per star system.
 */
export function createSunMaterial(
  coreHex = 0xfff5db,
  midHex = 0xffb857,
  edgeHex = 0xf25c14
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreCol: { value: new THREE.Color(coreHex) },
      uMidCol: { value: new THREE.Color(midHex) },
      uEdgeCol: { value: new THREE.Color(edgeHex) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;
      void main() {
        vObjPos = normalize(position);
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uCoreCol;
      uniform vec3 uMidCol;
      uniform vec3 uEdgeCol;
      varying vec3 vNormal;
      varying vec3 vObjPos;
      varying vec3 vViewDir;

      ${NOISE_GLSL}

      void main() {
        float gran = fbm(vObjPos * 7.5 + vec3(uTime * 0.04, -uTime * 0.03, uTime * 0.02));
        float flare = ridgedFbm(vObjPos * 4.0 - vec3(uTime * 0.05));
        float limb = pow(max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 0.55);

        vec3 col = mix(uEdgeCol, uMidCol, clamp(limb + gran * 0.25, 0.0, 1.0));
        col = mix(col, uCoreCol, clamp(limb * 0.85 + flare * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col * 1.65, 1.0);
      }
    `,
  });
}

/**
 * Relativistic glowing plasma accretion disk shader for Black Holes.
 */
export function createAccretionDiskMaterial(
  innerRadius: number,
  outerRadius: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uInnerRadius: { value: innerRadius },
      uOuterRadius: { value: outerRadius },
    },
    vertexShader: /* glsl */ `
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      varying vec3 vLocalPos;

      ${NOISE_GLSL}

      void main() {
        float r = length(vLocalPos.xy);
        float t = clamp((r - uInnerRadius) / (uOuterRadius - uInnerRadius), 0.0, 1.0);
        float angle = atan(vLocalPos.y, vLocalPos.x);

        float swirl = angle + (1.0 - t) * 9.0 - uTime * (1.4 + (1.0 - t) * 2.2);
        float streak = fbm(vec3(cos(swirl) * 3.0, sin(swirl) * 3.0, t * 8.0));
        float ringEnv = smoothstep(0.0, 0.09, t) * pow(1.0 - t, 1.65);

        vec3 hotInner = vec3(1.0, 0.94, 0.82);
        vec3 amberPlasma = vec3(1.0, 0.48, 0.12);
        vec3 coolOuter = vec3(0.45, 0.16, 0.65);

        vec3 col = mix(hotInner, amberPlasma, smoothstep(0.05, 0.42, t));
        col = mix(col, coolOuter, smoothstep(0.48, 0.95, t));

        float alpha = clamp(ringEnv * (0.55 + streak * 0.85), 0.0, 0.95);
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * 1.45, alpha);
      }
    `,
  });
}

/**
 * Glowing Photon Sphere / Einstein Ring rim shader around Black Hole event horizon.
 */
export function createBlackHolePhotonRimMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vPosWorld = wp.xyz;
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vNormalWorld;
      varying vec3 vPosWorld;

      void main() {
        vec3 N = normalize(vNormalWorld);
        vec3 V = normalize(cameraPosition - vPosWorld);
        float rim = pow(clamp(0.74 - dot(-N, V), 0.0, 1.0), 4.2);
        float pulse = 0.92 + 0.08 * sin(uTime * 2.5);
        vec3 col = mix(vec3(1.0, 0.52, 0.14), vec3(0.78, 0.92, 1.0), rim);
        gl_FragColor = vec4(col * 1.8 * pulse, rim * 0.95);
      }
    `,
  });
}

/**
 * Soft additive glowing comet ion/dust tail gradient shader.
 */
export function createCometTailMaterial(colorHex: number, opacity = 0.65): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        // Cylinder UV.y goes 0 at tail tip -> 1 at bright coma tip (or vice versa)
        float along = clamp(vUv.y, 0.0, 1.0);
        float shimmer = 0.85 + 0.15 * sin(along * 18.0 - uTime * 3.5 + vUv.x * 12.0);
        float alpha = pow(along, 1.8) * uOpacity * shimmer;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(uColor * (0.8 + along * 0.9), alpha);
      }
    `,
  });
}
