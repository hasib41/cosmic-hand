import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Stars, Sparkles } from '@react-three/drei';
import { EffectComposer, Bloom, Vignette, ChromaticAberration } from '@react-three/postprocessing';
import { BlendFunction } from 'postprocessing';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { Input } from '../types';
import {
  createAtmosphereMaterial,
  createMoonMaterial,
  createPlanetMaterial,
  createSunMaterial,
  type MoonPalette,
  type PlanetPalette,
} from '../materials/materials';

type MoonDef = {
  id: string;
  name: string;
  radius: number;
  speed: number;
  phase: number;
  tiltAmp: number;
  tiltPhase: number;
  size: number;
  palette: MoonPalette;
};

const SUN_POS = new THREE.Vector3(14, 5, -8);
const SUN_SIZE = 2.4;

const PLANET_PALETTE: PlanetPalette = {
  deep: '#241306',
  light: '#d6a66a',
  storm: '#d7391b',
  atmosphere: '#ffb774',
};
const ATMOSPHERE_COLOR = '#ff9f62';

const MOONS: readonly MoonDef[] = [
  {
    id: 'io', name: 'Io',
    radius: 2.4, speed: 0.24, phase: 0.0, tiltAmp: 0.25, tiltPhase: 0.0, size: 0.32,
    palette: { low: '#6b2e0c', high: '#f4b650', mare: '#3b1708', craterStrength: 0.5, surfaceScale: 1.25 },
  },
  {
    id: 'europa', name: 'Europa',
    radius: 3.3, speed: 0.15, phase: 1.3, tiltAmp: 0.45, tiltPhase: 0.6, size: 0.28,
    palette: { low: '#b1c0cf', high: '#eef3f8', mare: '#6e7e90', craterStrength: 0.18, surfaceScale: 0.85 },
  },
  {
    id: 'callisto', name: 'Callisto',
    radius: 4.3, speed: 0.09, phase: 2.5, tiltAmp: 0.30, tiltPhase: 2.1, size: 0.45,
    palette: { low: '#3a3128', high: '#a8947c', mare: '#16110a', craterStrength: 1.0, surfaceScale: 1.0 },
  },
  {
    id: 'ganymede', name: 'Ganymede',
    radius: 5.5, speed: 0.055, phase: 4.2, tiltAmp: 0.70, tiltPhase: 1.4, size: 0.52,
    palette: { low: '#544e45', high: '#c4b8a8', mare: '#2a241d', craterStrength: 0.7, surfaceScale: 0.95 },
  },
];

// Spring-damper that pulls a released moon back to its orbit. Slightly
// underdamped (ratio = DAMPING / (2 * sqrt(SPRING_K)) ≈ 0.89) so there's
// a subtle overshoot that reads as "settling into a groove".
const SPRING_K = 5.5;
const DAMPING = 4.2;
// How strongly the estimated drag velocity is smoothed — lower = noisier
// velocity, higher = laggy response to quick flicks.
const DRAG_VEL_ALPHA = 0.35;
// Max screen-space distance (NDC) where a pinch can snap onto a moon.
const GRAB_SCREEN_RADIUS = 0.18;

type MoonRuntime = {
  def: MoonDef;
  mesh: THREE.Mesh | null;
  material: THREE.ShaderMaterial;
  heldOffset: THREE.Vector3;
  velocity: THREE.Vector3;
  lastOrbit: THREE.Vector3;
};

type Props = {
  inputRef: RefObject<Input>;
  pausedRef: RefObject<boolean>;
  onGrabbedChange: (moonName: string | null) => void;
};

function Sun() {
  const material = useMemo(() => createSunMaterial(), []);
  const meshRef = useRef<THREE.Mesh>(null);
  useFrame((_, dt) => {
    material.uniforms.uTime.value += dt;
    if (meshRef.current) meshRef.current.rotation.y += dt * 0.04;
  });
  return (
    <>
      <mesh ref={meshRef} position={SUN_POS}>
        <sphereGeometry args={[SUN_SIZE, 64, 64]} />
        <primitive object={material} attach="material" />
      </mesh>
      {/* Soft corona — a larger transparent sphere picked up by bloom. */}
      <mesh position={SUN_POS}>
        <sphereGeometry args={[SUN_SIZE * 1.9, 32, 32]} />
        <meshBasicMaterial color="#ffd08a" transparent opacity={0.06} toneMapped={false} />
      </mesh>
    </>
  );
}

function Planet() {
  const planetMat = useMemo(() => createPlanetMaterial(PLANET_PALETTE, SUN_POS), []);
  const atmoMat = useMemo(() => createAtmosphereMaterial(ATMOSPHERE_COLOR, SUN_POS), []);
  const groupRef = useRef<THREE.Group>(null);

  useFrame((_, dt) => {
    planetMat.uniforms.uTime.value += dt;
    if (groupRef.current) groupRef.current.rotation.y += dt * 0.05;
  });

  return (
    <group ref={groupRef}>
      <mesh>
        <sphereGeometry args={[1, 96, 96]} />
        <primitive object={planetMat} attach="material" />
      </mesh>
      <mesh scale={1.06}>
        <sphereGeometry args={[1, 64, 64]} />
        <primitive object={atmoMat} attach="material" />
      </mesh>

      {/* Orbital guide rings — barely visible, reinforce depth. */}
      {MOONS.map((m) => (
        <mesh key={`ring-${m.id}`} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry args={[m.radius - 0.008, m.radius + 0.008, 128]} />
          <meshBasicMaterial color="#a78bfa" transparent opacity={0.07} side={THREE.DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

function Moons({ inputRef, pausedRef, onGrabbedChange }: Props) {
  const { camera } = useThree();

  const runtimes = useMemo<MoonRuntime[]>(
    () =>
      MOONS.map((def) => ({
        def,
        mesh: null,
        material: createMoonMaterial(def.palette, SUN_POS),
        heldOffset: new THREE.Vector3(),
        velocity: new THREE.Vector3(),
        lastOrbit: new THREE.Vector3(),
      })),
    [],
  );

  const grabRef = useRef<{ moonId: string | null; depth: number }>({ moonId: null, depth: 0 });
  const orbitTimeRef = useRef(0);
  const lastNotifiedGrabbedRef = useRef<string | null>(null);

  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const ndcVec = useMemo(() => new THREE.Vector2(), []);
  const projected = useMemo(() => new THREE.Vector3(), []);
  const heldTarget = useMemo(() => new THREE.Vector3(), []);
  const tmpVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, dt) => {
    const input = inputRef.current;
    const paused = pausedRef.current === true;
    if (!paused) orbitTimeRef.current += dt;
    const t = orbitTimeRef.current;
    const cursor = input?.cursorNdc ?? null;

    if (input?.resetEdge) {
      input.resetEdge = false;
      for (const rt of runtimes) {
        rt.heldOffset.set(0, 0, 0);
        rt.velocity.set(0, 0, 0);
      }
      grabRef.current = { moonId: null, depth: 0 };
    }

    if (input?.pinchDownEdge && cursor) {
      input.pinchDownEdge = false;
      let best: MoonRuntime | null = null;
      let bestDist = GRAB_SCREEN_RADIUS;
      for (const rt of runtimes) {
        if (!rt.mesh) continue;
        projected.copy(rt.mesh.position).project(camera);
        const d = Math.hypot(projected.x - cursor.x, projected.y - cursor.y);
        if (d < bestDist) {
          bestDist = d;
          best = rt;
        }
      }
      if (best?.mesh) {
        grabRef.current = {
          moonId: best.def.id,
          depth: camera.position.distanceTo(best.mesh.position),
        };
      }
    }

    if (input?.pinchUpEdge) {
      input.pinchUpEdge = false;
      grabRef.current = { moonId: null, depth: 0 };
    }
    if (!cursor && grabRef.current.moonId) {
      grabRef.current = { moonId: null, depth: 0 };
    }

    const stepDt = Math.min(dt, 0.05);

    for (const rt of runtimes) {
      const { def, mesh } = rt;
      if (!mesh) continue;

      const angle = def.phase + t * def.speed;
      rt.lastOrbit.set(
        Math.cos(angle) * def.radius,
        Math.sin(angle + def.tiltPhase) * def.tiltAmp,
        Math.sin(angle) * def.radius,
      );

      if (grabRef.current.moonId === def.id && cursor) {
        ndcVec.set(cursor.x, cursor.y);
        raycaster.setFromCamera(ndcVec, camera);
        heldTarget
          .copy(raycaster.ray.origin)
          .addScaledVector(raycaster.ray.direction, grabRef.current.depth);
        tmpVec.copy(heldTarget).sub(rt.lastOrbit);
        // Velocity = smoothed (newOffset - oldOffset) / dt, so a released
        // moon carries the user's last flick as momentum.
        const instV = tmpVec.clone().sub(rt.heldOffset).divideScalar(Math.max(stepDt, 1e-3));
        rt.velocity.lerp(instV, DRAG_VEL_ALPHA);
        rt.heldOffset.copy(tmpVec);
      } else {
        // Spring-damper: F = -k*x - c*v ; v += F * dt ; x += v * dt.
        tmpVec.copy(rt.heldOffset).multiplyScalar(-SPRING_K).addScaledVector(rt.velocity, -DAMPING);
        rt.velocity.addScaledVector(tmpVec, stepDt);
        rt.heldOffset.addScaledVector(rt.velocity, stepDt);
      }

      mesh.position.copy(rt.lastOrbit).add(rt.heldOffset);
      mesh.rotation.y += dt * 0.22;
      mesh.rotation.x += dt * 0.09;
    }

    const currentlyGrabbed = grabRef.current.moonId;
    if (currentlyGrabbed !== lastNotifiedGrabbedRef.current) {
      lastNotifiedGrabbedRef.current = currentlyGrabbed;
      const name = runtimes.find((r) => r.def.id === currentlyGrabbed)?.def.name ?? null;
      onGrabbedChange(name);
    }
  });

  return (
    <>
      {runtimes.map((rt) => (
        <mesh
          key={rt.def.id}
          ref={(m: THREE.Mesh | null) => {
            rt.mesh = m;
          }}
        >
          <sphereGeometry args={[rt.def.size, 64, 64]} />
          <primitive object={rt.material} attach="material" />
        </mesh>
      ))}
    </>
  );
}

function Effects() {
  const caOffset = useMemo(() => new THREE.Vector2(0.0006, 0.0012), []);
  return (
    <EffectComposer multisampling={0}>
      <Bloom intensity={1.15} luminanceThreshold={0.22} luminanceSmoothing={0.9} mipmapBlur />
      <ChromaticAberration
        offset={caOffset}
        radialModulation={false}
        modulationOffset={0}
        blendFunction={BlendFunction.NORMAL}
      />
      <Vignette eskil={false} offset={0.18} darkness={0.8} />
    </EffectComposer>
  );
}

export default function Scene(props: Props) {
  return (
    <Canvas
      dpr={[1, 2]}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
      camera={{ position: [0, 2.2, 11], fov: 48, near: 0.1, far: 400 }}
    >
      <color attach="background" args={['#02030c']} />
      <fog attach="fog" args={['#02030c', 22, 48]} />

      {/* Starlight ambient keeps dark sides from going pure black. */}
      <ambientLight intensity={0.08} color="#24385c" />
      {/* Directional "sun light" matches the Sun mesh position. */}
      <directionalLight position={SUN_POS} intensity={1.4} color="#fff2cc" />

      <Stars radius={120} depth={80} count={8000} factor={3.8} saturation={0.15} fade speed={0.4} />
      <Sparkles count={90} scale={24} size={2.2} speed={0.18} color="#c4b5fd" opacity={0.55} />

      <Sun />
      <Planet />
      <Moons {...props} />

      <Effects />
    </Canvas>
  );
}
