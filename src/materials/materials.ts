import * as THREE from 'three';
import {
  ATMOSPHERE_FRAGMENT,
  MOON_FRAGMENT,
  PLANET_FRAGMENT,
  SPHERE_VERTEX,
  SUN_FRAGMENT,
} from './shaders';

export type PlanetPalette = {
  deep: string;
  light: string;
  storm: string;
  atmosphere: string;
};

export type MoonPalette = {
  low: string;
  high: string;
  mare: string;
  craterStrength: number;
  surfaceScale: number;
};

const vec3 = (hex: string) => new THREE.Color(hex);

export function createPlanetMaterial(palette: PlanetPalette, lightPos: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX,
    fragmentShader: PLANET_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uLightPos: { value: lightPos },
      uColorDeep: { value: vec3(palette.deep) },
      uColorLight: { value: vec3(palette.light) },
      uColorStorm: { value: vec3(palette.storm) },
      uAtmosphere: { value: vec3(palette.atmosphere) },
    },
  });
}

export function createAtmosphereMaterial(color: string, lightPos: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX,
    fragmentShader: ATMOSPHERE_FRAGMENT,
    uniforms: {
      uColor: { value: vec3(color) },
      uLightPos: { value: lightPos },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

export function createMoonMaterial(palette: MoonPalette, lightPos: THREE.Vector3) {
  return new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX,
    fragmentShader: MOON_FRAGMENT,
    uniforms: {
      uLightPos: { value: lightPos },
      uColorLow: { value: vec3(palette.low) },
      uColorHigh: { value: vec3(palette.high) },
      uColorMare: { value: vec3(palette.mare) },
      uCraterStrength: { value: palette.craterStrength },
      uSurfaceScale: { value: palette.surfaceScale },
    },
  });
}

export function createSunMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: SPHERE_VERTEX,
    fragmentShader: SUN_FRAGMENT,
    uniforms: {
      uTime: { value: 0 },
      uColorCore: { value: vec3('#fff3b0') },
      uColorFlare: { value: vec3('#ffb347') },
    },
    toneMapped: false,
  });
}
