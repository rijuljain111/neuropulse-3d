import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BRAIN_REGIONS, NEURAL_PATHWAYS } from '../../data/brainAtlas';
import type { NeuralPathway, PathwayNeuroState } from '../../types/neuro';
import { getPathwayColor } from '../../utils/brainColors';

export interface NeuralPathwaysProps {
  pathwayStates: Record<string, PathwayNeuroState>;
  isFocusTimerRunning: boolean;
}

const NOOP_RAYCAST = (): void => {
  // Decorative tracts must never block focal region hover/click
};

const SHARED_IMPULSE_SPHERE = new THREE.SphereGeometry(0.0065, 8, 8);
const BEAD_OFFSETS = [0, 0.5];

interface PathwayItemProps {
  pathway: NeuralPathway;
  state: PathwayNeuroState | undefined;
  index: number;
  isFocusTimerRunning: boolean;
}

function PathwayItem({ pathway, state, index, isFocusTimerRunning }: PathwayItemProps) {
  const active = state?.active ?? false;
  const strength = state?.strength ?? 0.15;
  const pulseSpeed = state?.pulseSpeed ?? 0.3;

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

  const radius = useMemo(() => {
    if (!active) return 0.0014;
    return Number((0.002 + Math.min(strength, 2.5) * 0.0014).toFixed(4));
  }, [active, strength]);

  const tubeGeometry = useMemo(() => {
    return new THREE.TubeGeometry(curve, 40, radius, 6, false);
  }, [curve, radius]);

  useEffect(() => {
    return () => {
      tubeGeometry.dispose();
    };
  }, [tubeGeometry]);

  const beadRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phaseRef = useRef<number>((index * 0.173) % 1);
  const scratchPos = useMemo(() => new THREE.Vector3(), []);

  useFrame((_, delta) => {
    if (!active) return;
    const effectiveSpeed = pulseSpeed * (isFocusTimerRunning ? 1.55 : 0.85);
    phaseRef.current = (phaseRef.current + Math.min(delta, 0.1) * effectiveSpeed) % 1;

    for (let b = 0; b < BEAD_OFFSETS.length; b++) {
      const mesh = beadRefs.current[b];
      if (!mesh) continue;
      const u = (phaseRef.current + BEAD_OFFSETS[b]) % 1;
      curve.getPointAt(u, scratchPos);
      mesh.position.copy(scratchPos);
    }
  });

  if (!active) {
    return (
      <mesh geometry={tubeGeometry} raycast={NOOP_RAYCAST} renderOrder={1}>
        <meshBasicMaterial
          color="#3f3f46"
          transparent
          opacity={0.035}
          depthWrite={false}
        />
      </mesh>
    );
  }

  const pathColors = useMemo(
    () =>
      getPathwayColor(
        BRAIN_REGIONS[pathway.from].hemisphere,
        BRAIN_REGIONS[pathway.to].hemisphere,
        state?.polarity ?? 'positive',
      ),
    [pathway.from, pathway.to, state?.polarity],
  );

  return (
    <group name={`pathway_${pathway.id}`}>
      <mesh geometry={tubeGeometry} raycast={NOOP_RAYCAST} renderOrder={2}>
        <meshBasicMaterial
          color={pathColors.tube}
          transparent
          opacity={Math.min(0.45, 0.2 + strength * 0.08)}
          depthWrite={false}
        />
      </mesh>

      {BEAD_OFFSETS.map((_, bIdx) => (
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
            color={pathColors.impulse}
            transparent
            opacity={0.85}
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
