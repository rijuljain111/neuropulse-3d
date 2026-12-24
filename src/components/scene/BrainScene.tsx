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

function LabPedestal({ isFocusTimerRunning }: { isFocusTimerRunning: boolean }) {
  const outerRingRef = useRef<THREE.Mesh>(null);
  const innerRingRef = useRef<THREE.Mesh>(null);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    if (outerRingRef.current) {
      outerRingRef.current.rotation.z = t * (isFocusTimerRunning ? 0.1 : 0.035);
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z = -t * (isFocusTimerRunning ? 0.14 : 0.05);
    }
  });

  return (
    <group position={[0, -1.16, -0.15]} name="cyberpunk_pedestal">
      <polarGridHelper
        args={[2.25, 12, 5, 64, '#1e3a5f', '#0a1220']}
        raycast={NOOP_RAYCAST}
      />

      <mesh
        ref={outerRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.004, 0]}
        raycast={NOOP_RAYCAST}
      >
        <ringGeometry args={[1.52, 1.535, 96]} />
        <meshBasicMaterial
          color="#38bdf8"
          transparent
          opacity={isFocusTimerRunning ? 0.28 : 0.11}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>

      <mesh
        ref={innerRingRef}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.007, 0]}
        raycast={NOOP_RAYCAST}
      >
        <ringGeometry args={[1.08, 1.09, 64]} />
        <meshBasicMaterial
          color="#64748b"
          transparent
          opacity={isFocusTimerRunning ? 0.22 : 0.1}
          side={THREE.DoubleSide}
          depthWrite={false}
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
        camera={{ position: [2.3, 0.82, 2.7], fov: 40, near: 0.1, far: 50 }}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
        onPointerMissed={() => onSelectRegion(null)}
      >
        <color attach="background" args={['#04070d']} />
        <fogExp2 attach="fog" args={['#04070d', 0.075]} />

        {/* Studio key/rim lighting so cortical gyri & sulci relief stay razor sharp */}
        <ambientLight intensity={0.22} color="#94a3b8" />
        <hemisphereLight args={['#b8d8f8', '#0f172a', 0.55]} />
        <directionalLight position={[2.8, 3.6, 3.4]} intensity={1.9} color="#e2f1ff" />
        <directionalLight position={[-3.4, 2.4, -2.8]} intensity={1.25} color="#38bdf8" />
        <directionalLight position={[3.2, -1.2, -2.5]} intensity={0.7} color="#64748b" />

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

        <LabPedestal isFocusTimerRunning={isFocusTimerRunning} />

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
