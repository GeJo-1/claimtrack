/**
 * ============================================================
 * FILE: client/src/components/hero/HeroScene.tsx
 * PURPOSE: The 3D hero: a glowing thread through seven stage markers, with an amber bead.
 * USED BY: client/src/components/hero/Hero3D.tsx (loaded on demand, never at start-up).
 * HOW IT WORKS (plain English): 1) a smooth curve is built from a few points and drawn as a
 *   tube 2) seven spheres sit along it, one per stage 3) an amber bead glides along the curve;
 *   each marker it has passed turns teal 4) the whole thing tilts a little toward the pointer
 *   5) with "reduce motion" it draws one still frame instead of animating 6) when the hero is
 *   scrolled out of view, drawing stops, to save battery.
 * RELATED REQUIREMENT: Section 6.2 (React Three Fiber, hero only); Section 6.4 (performance)
 * ============================================================
 */

import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
  CatmullRomCurve3,
  Color,
  MathUtils,
  Vector3,
  type Group,
  type Mesh,
  type MeshStandardMaterial,
} from 'three';
import { brand } from '@/brand.config';

// ------------------------------------------------------------
// SECTION 1: Look and layout
// ------------------------------------------------------------
const STAGES = 7;
const STATIC_PROGRESS = 0.55; // where the bead rests when motion is reduced
const BASE_TURN = -0.25; // the scene's resting angle

const THREAD = new Color(brand.colors.primary[500]);
const DONE = new Color(brand.colors.primary[300]);
const PENDING = new Color('#8FA9AD');
const AMBER = new Color(brand.colors.accent[500]);

// A gentle S-shaped path (x, y, z) from bottom-left to top-right.
const PATH: [number, number, number][] = [
  [-2.5, -1.3, 0],
  [-1.7, -1.1, 0.3],
  [-0.8, -0.5, 0.5],
  [0, -0.1, 0],
  [0.8, 0.3, -0.4],
  [1.7, 0.8, -0.2],
  [2.5, 1.25, 0.3],
];

const scratch = new Vector3(); // reused every frame so we do not create garbage

// ------------------------------------------------------------
// SECTION 2: The thread, markers and bead
// ------------------------------------------------------------
function Thread({ reducedMotion }: { reducedMotion: boolean }) {
  const group = useRef<Group>(null);
  const bead = useRef<Mesh>(null);
  const markers = useRef<(Mesh | null)[]>([]);

  const curve = useMemo(
    () => new CatmullRomCurve3(PATH.map(([x, y, z]) => new Vector3(x, y, z))),
    [],
  );
  const stops = useMemo(
    () => Array.from({ length: STAGES }, (_, i) => curve.getPoint(i / (STAGES - 1))),
    [curve],
  );

  // Runs before every drawn frame.
  useFrame((state, delta) => {
    const elapsed = reducedMotion ? 0 : state.clock.elapsedTime;

    // The bead goes out and back over 14 seconds, easing at both ends.
    const phase = (elapsed / 7) % 2;
    const leg = phase < 1 ? phase : 2 - phase;
    const progress = reducedMotion ? STATIC_PROGRESS : leg * leg * (3 - 2 * leg);
    bead.current?.position.copy(curve.getPoint(progress, scratch));

    // Markers the bead has reached turn teal; the current one pulses.
    const blend = reducedMotion ? 1 : 1 - Math.exp(-delta * 8);
    const active = Math.min(STAGES - 1, Math.floor(progress * (STAGES - 1) + 0.02));
    markers.current.forEach((marker, index) => {
      if (!marker) return;
      (marker.material as MeshStandardMaterial).color.lerp(index <= active ? DONE : PENDING, blend);
      marker.scale.setScalar(
        index === active ? 1.2 + (reducedMotion ? 0 : 0.08 * Math.sin(elapsed * 4)) : 1,
      );
    });

    // Tilt a little toward the pointer.
    const turn = group.current;
    if (turn) {
      turn.rotation.y = MathUtils.damp(
        turn.rotation.y,
        reducedMotion ? BASE_TURN : BASE_TURN + state.pointer.x * 0.3,
        3,
        delta,
      );
      turn.rotation.x = MathUtils.damp(
        turn.rotation.x,
        reducedMotion ? 0.1 : 0.1 - state.pointer.y * 0.15,
        3,
        delta,
      );
    }
  });

  return (
    <group ref={group} rotation={[0.1, BASE_TURN, 0]}>
      <mesh>
        <tubeGeometry args={[curve, 200, 0.035, 8, false]} />
        <meshStandardMaterial color={THREAD} roughness={0.35} metalness={0.2} />
      </mesh>

      {stops.map((point, index) => (
        <mesh
          key={index}
          position={point}
          ref={(mesh) => {
            markers.current[index] = mesh;
          }}
        >
          <sphereGeometry args={[0.15, 32, 32]} />
          <meshStandardMaterial color={PENDING} roughness={0.4} metalness={0.1} />
        </mesh>
      ))}

      <mesh ref={bead}>
        <sphereGeometry args={[0.13, 24, 24]} />
        <meshStandardMaterial color={AMBER} emissive={AMBER} emissiveIntensity={0.9} />
        <mesh scale={2.3}>
          <sphereGeometry args={[0.13, 16, 16]} />
          <meshBasicMaterial color={AMBER} transparent opacity={0.16} />
        </mesh>
      </mesh>
    </group>
  );
}

// ------------------------------------------------------------
// SECTION 3: The canvas
// ------------------------------------------------------------
interface HeroSceneProps {
  /** False while the hero is scrolled out of view (drawing pauses). */
  visible: boolean;
  reducedMotion: boolean;
  /** Called once the 3D view is running, so the flat picture can fade away. */
  onReady: () => void;
}

/** Draws the 3D hero. Transparent, so the page's gradient shows through. */
export default function HeroScene({ visible, reducedMotion, onReady }: HeroSceneProps) {
  return (
    <Canvas
      frameloop={reducedMotion ? 'demand' : visible ? 'always' : 'never'}
      dpr={[1, 1.75]}
      camera={{ position: [0, 0, 6.2], fov: 38 }}
      gl={{ antialias: true, powerPreference: 'low-power' }}
      onCreated={onReady}
    >
      <ambientLight intensity={0.8} />
      <directionalLight position={[3, 4, 5]} intensity={2} />
      <Thread reducedMotion={reducedMotion} />
    </Canvas>
  );
}
