import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAIN_REGIONS, NEURAL_PATHWAYS } from '../../data/brainAtlas';
import type { NeuralPathway, PathwayNeuroState } from '../../types/neuro';

export interface NeuralPathwaysProps {
  pathwayStates: Record<string, PathwayNeuroState>;
  isFocusTimerRunning: boolean;
}

const NOOP_RAYCAST = (): void => {
  // Intentionally disabled so pathways and impulse beads never block region selection
};

const SHARED_IMPULSE_SPHERE = new THREE.SphereGeometry(0.017, 10, 10);
const BEAD_OFFSETS = [0, 0.333, 0.666];

interface PathwayItemProps {
  pathway: NeuralPathway;
  state: PathwayNeuroState | undefined;
  index: number;
  isFocusTimerRunning: boolean;
}

function PathwayItem({ pathway, state, index, isFocusTimerRunning }: PathwayItemProps) {
  const active = state?.active ?? false;
  const strength = state?.strength ?? 0.15;
  const pulseSpeed = state?.pulseSpeed ?? 0.4;

  const curve = useMemo(() => {
    const start = new THREE.Vector3(...BRAIN_REGIONS[pathway.from].position);
    const end = new THREE.Vector3(...BRAIN_REGIONS[pathway.to].position);
    const pts = [
      start,
      ...pathway.waypoints.map((wp) => new THREE.Vector3(...wp)),
      end,
    ];
    return new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  }, [pathway]);

  // Quantize radius slightly so TubeGeometry only rebuilds on meaningful LTP strength changes
  const radius = useMemo(() => {
    if (!active) return 0.004;
    return Number((0.006 + strength * 0.008).toFixed(4));
  }, [active, strength]);

  const tubeGeometry = useMemo(() => {
    return new THREE.TubeGeometry(curve, 44, radius, 8, false);
  }, [curve, radius]);

  useEffect(() => {
    return () => {
      tubeGeometry.dispose();
    };
  }, [tubeGeometry]);

  const hdrImpulseColor = useMemo(() => {
    return new THREE.Color(pathway.color).multiplyScalar(2.6);
  }, [pathway.color]);

  const tubeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const beadRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phaseRef = useRef<number>((index * 0.173) % 1);
  const scratchPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    if (tubeMatRef.current) {
      const baseIntensity = active ? 1.4 + strength * 0.45 : 0.1;
      const focusBoost =
        active && isFocusTimerRunning ? 0.35 * Math.sin(t * 4.2 + index * 0.6) : 0;
      tubeMatRef.current.emissiveIntensity = Math.max(0.08, baseIntensity + focusBoost);
    }

    if (!active) return;

    const effectiveSpeed = pulseSpeed * (isFocusTimerRunning ? 1.85 : 1.0);
    phaseRef.current = (phaseRef.current + Math.min(delta, 0.1) * effectiveSpeed) % 1;

    for (let b = 0; b < BEAD_OFFSETS.length; b++) {
      const mesh = beadRefs.current[b];
      if (!mesh) continue;
      const u = (phaseRef.current + BEAD_OFFSETS[b]) % 1;
      curve.getPointAt(u, scratchPos);
      mesh.position.copy(scratchPos);

      // Gentle scale taper near endpoints and swell with strength
      const edgeEnv = 0.65 + 0.45 * Math.sin(Math.PI * u);
      const scale = edgeEnv * (0.85 + Math.min(strength, 2.5) * 0.22);
      mesh.scale.setScalar(scale);
    }
  });

  return (
    <group name={`pathway_${pathway.id}`}>
      <mesh geometry={tubeGeometry} raycast={NOOP_RAYCAST} renderOrder={2}>
        <meshStandardMaterial
          ref={tubeMatRef}
          color={active ? pathway.color : '#1e293b'}
          emissive={pathway.color}
          emissiveIntensity={active ? 1.4 + strength * 0.45 : 0.1}
          roughness={0.3}
          metalness={0.1}
          transparent
          opacity={active ? Math.min(0.92, 0.48 + strength * 0.2) : 0.14}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {active &&
        BEAD_OFFSETS.map((_, bIdx) => (
          <mesh
            key={bIdx}
            ref={(el) => {
              beadRefs.current[bIdx] = el;
            }}
            geometry={SHARED_IMPULSE_SPHERE}
            raycast={NOOP_RAYCAST}
            renderOrder={3}
          >
            <meshBasicMaterial
              color={hdrImpulseColor}
              transparent
              opacity={0.95}
              depthWrite={false}
              toneMapped={false}
            />
          </mesh>
        ))}
    </group>
  );
}

export function NeuralPathways({ pathwayStates, isFocusTimerRunning }: NeuralPathwaysProps) {
  return (
    <group name="neural_pathways_group">
      {NEURAL_PATHWAYS.map((pathway, idx) => (
        <PathwayItem
          key={pathway.id}
          pathway={pathway}
          state={pathwayStates[pathway.id]}
          index={idx}
          isFocusTimerRunning={isFocusTimerRunning}
        />
      ))}
    </group>
  );
}
