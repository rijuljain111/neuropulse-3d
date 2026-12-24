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

const SHARED_IMPULSE_SPHERE = new THREE.SphereGeometry(0.0095, 10, 10);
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
  const pulseSpeed = state?.pulseSpeed ?? 0.35;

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
    if (!active) return 0.0022;
    return Number((0.0034 + Math.min(strength, 2.5) * 0.0026).toFixed(4));
  }, [active, strength]);

  const tubeGeometry = useMemo(() => {
    return new THREE.TubeGeometry(curve, 44, radius, 6, false);
  }, [curve, radius]);

  useEffect(() => {
    return () => {
      tubeGeometry.dispose();
    };
  }, [tubeGeometry]);

  const accentColor = useMemo(() => {
    if (pathway.color === '#a855f7') return '#a78bfa';
    if (pathway.color === '#fbbf24') return '#f59e0b';
    return '#22d3ee';
  }, [pathway.color]);

  const hdrImpulseColor = useMemo(() => {
    return new THREE.Color(accentColor).multiplyScalar(1.9);
  }, [accentColor]);

  const tubeMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const beadRefs = useRef<Array<THREE.Mesh | null>>([]);
  const phaseRef = useRef<number>((index * 0.173) % 1);
  const scratchPos = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }, delta) => {
    const t = clock.getElapsedTime();

    if (tubeMatRef.current) {
      const baseIntensity = active ? 0.85 + Math.min(strength, 2.0) * 0.25 : 0.02;
      const focusBoost =
        active && isFocusTimerRunning ? 0.28 * Math.sin(t * 4.0 + index * 0.5) : 0;
      tubeMatRef.current.emissiveIntensity = Math.max(0.02, baseIntensity + focusBoost);
    }

    if (!active) return;

    const effectiveSpeed = pulseSpeed * (isFocusTimerRunning ? 1.7 : 1.0);
    phaseRef.current = (phaseRef.current + Math.min(delta, 0.1) * effectiveSpeed) % 1;

    for (let b = 0; b < BEAD_OFFSETS.length; b++) {
      const mesh = beadRefs.current[b];
      if (!mesh) continue;
      const u = (phaseRef.current + BEAD_OFFSETS[b]) % 1;
      curve.getPointAt(u, scratchPos);
      mesh.position.copy(scratchPos);

      const edgeEnv = 0.55 + 0.55 * Math.sin(Math.PI * u);
      const scale = edgeEnv * (0.85 + Math.min(strength, 2.5) * 0.15);
      mesh.scale.setScalar(scale);
    }
  });

  return (
    <group name={`pathway_${pathway.id}`}>
      <mesh geometry={tubeGeometry} raycast={NOOP_RAYCAST} renderOrder={2}>
        <meshStandardMaterial
          ref={tubeMatRef}
          color={active ? accentColor : '#334155'}
          emissive={active ? accentColor : '#1e293b'}
          emissiveIntensity={active ? 0.85 + Math.min(strength, 2.0) * 0.25 : 0.02}
          roughness={0.35}
          metalness={0.1}
          transparent
          opacity={active ? Math.min(0.8, 0.36 + strength * 0.15) : 0.06}
          depthWrite={false}
          toneMapped={!active}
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
              opacity={0.92}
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
