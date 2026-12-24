import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  BrainRegionId,
  CameraPreset,
  PathwayNeuroState,
  RegionNeuroState,
} from '../../types/neuro';
import { BrainModel } from './BrainModel';
import { CameraRig } from './CameraRig';
import { NeuralPathways } from './NeuralPathways';
import { PostProcessingEffects } from './PostProcessingEffects';

export interface BrainSceneProps {
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  pathwayStates: Record<string, PathwayNeuroState>;
  selectedRegionId: BrainRegionId | null;
  onSelectRegion: (regionId: BrainRegionId | null) => void;
  cameraPreset: CameraPreset;
  /** Monotonically incremented on every preset click so re-clicking the active preset re-centers after manual orbit */
  cameraPresetTrigger: number;
  autoRotate: boolean;
  isFocusTimerRunning: boolean;
}

const NOOP_RAYCAST = (): void => {
  // Pedestal elements must never intercept brain region clicks
};

function CyberpunkPedestal({ isFocusTimerRunning }: { isFocusTimerRunning: boolean }) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = t * (isFocusTimerRunning ? 0.14 : 0.05);
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = -t * (isFocusTimerRunning ? 0.2 : 0.08);
    }
  });

  return (
    <group position={[0, -1.15, -0.15]} name="cyberpunk_pedestal">
      <polarGridHelper
        args={[2.4, 16, 6, 64, '#0ea5e9', '#0f172a']}
        raycast={NOOP_RAYCAST}
      />

      {/* Outer scanner ring */}
      <mesh
        ref={outerRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, 0]}
        raycast={NOOP_RAYCAST}
      >
        <ringGeometry args={[1.55, 1.58, 96]} />
        <meshBasicMaterial
          color="#00f0ff"
          transparent
          opacity={isFocusTimerRunning ? 0.34 : 0.18}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>

      {/* Inner dashed-style violet ring */}
      <mesh
        ref={innerRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.008, 0]}
        raycast={NOOP_RAYCAST}
      >
        <ringGeometry args={[1.12, 1.138, 64]} />
        <meshBasicMaterial
          color="#a855f7"
          transparent
          opacity={isFocusTimerRunning ? 0.28 : 0.14}
          side={THREE.DoubleSide}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

export function BrainScene({
  regionStates,
  pathwayStates,
  selectedRegionId,
  onSelectRegion,
  cameraPreset,
  cameraPresetTrigger,
  autoRotate,
  isFocusTimerRunning,
}: BrainSceneProps) {
  return (
    <div className="relative h-full w-full">
      <Canvas
        camera={{ position: [2.3, 0.85, 2.75], fov: 42, near: 0.1, far: 50 }}
        dpr={[1, 2]}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        onPointerMissed={() => onSelectRegion(null)}
      >
        <color attach="background" args={['#030408']} />
        <fogExp2 attach="fog" args={['#030408', 0.085]} />

        {/* Scene lighting tuned for MeshPhysicalMaterial clearcoat & bioluminescent rim highlights */}
        <ambientLight intensity={0.28} color="#94a3b8" />
        <hemisphereLight args={['#38bdf8', '#1e1b4b', 0.45]} />
        <directionalLight position={[-3.5, 3.0, -2.5]} intensity={1.6} color="#00f0ff" />
        <directionalLight position={[3.5, -1.5, -2.0]} intensity={1.3} color="#a855f7" />
        <directionalLight position={[0.5, 2.5, 4.0]} intensity={0.75} color="#e2e8f0" />

        <BrainModel
          regionStates={regionStates}
          selectedRegionId={selectedRegionId}
          onSelectRegion={onSelectRegion}
          isFocusTimerRunning={isFocusTimerRunning}
        />

        <NeuralPathways
          pathwayStates={pathwayStates}
          isFocusTimerRunning={isFocusTimerRunning}
        />

        <CyberpunkPedestal isFocusTimerRunning={isFocusTimerRunning} />

        <CameraRig
          cameraPreset={cameraPreset}
          cameraPresetTrigger={cameraPresetTrigger}
          autoRotate={autoRotate}
        />

        <PostProcessingEffects />
      </Canvas>
    </div>
  );
}
