import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type {
  BrainRegionId,
  CameraPreset,
  PathwayNeuroState,
  RegionNeuroState,
} from '../../types/neuro';
import { BrainBase } from './BrainBase';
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
  cameraPresetTrigger: number;
  autoRotate: boolean;
  isFocusTimerRunning: boolean;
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
        camera={{ position: [2.35, 0.78, 2.65], fov: 38, near: 0.1, far: 50 }}
        dpr={[1, 2]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.02,
        }}
        onPointerMissed={() => onSelectRegion(null)}
      >
        <color attach="background" args={['#060608']} />
        <fogExp2 attach="fog" args={['#060608', 0.06]} />

        {/* Minimal neutral studio lighting to sculpt cortical folds without color tint */}
        <ambientLight intensity={0.26} color="#d4d4d8" />
        <hemisphereLight args={['#f4f4f5', '#09090b', 0.55]} />
        <directionalLight position={[3.0, 4.0, 3.2]} intensity={1.85} color="#ffffff" />
        <directionalLight position={[-3.2, 1.8, -2.5]} intensity={1.05} color="#d4d4d8" />
        <directionalLight position={[2.2, -2.0, -2.2]} intensity={0.45} color="#71717a" />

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

        <BrainBase regionStates={regionStates} />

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
