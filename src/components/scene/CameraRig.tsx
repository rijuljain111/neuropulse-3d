import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { CAMERA_PRESETS } from '../../data/brainAtlas';
import type { CameraPreset } from '../../types/neuro';

export interface CameraRigProps {
  cameraPreset: CameraPreset;
  cameraPresetTrigger: number;
  autoRotate: boolean;
}

export function CameraRig({
  cameraPreset,
  cameraPresetTrigger,
  autoRotate,
}: CameraRigProps) {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();

  const isTransitioningRef = useRef(false);
  const isInitialMountRef = useRef(true);
  const goalPositionRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].position));
  const goalTargetRef = useRef(new THREE.Vector3(...CAMERA_PRESETS[cameraPreset].target));

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    goalPositionRef.current.set(...preset.position);
    goalTargetRef.current.set(...preset.target);

    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      camera.position.set(...preset.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...preset.target);
        controlsRef.current.update();
      }
      isTransitioningRef.current = false;
      return;
    }

    isTransitioningRef.current = true;
  }, [camera, cameraPreset, cameraPresetTrigger]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls || !isTransitioningRef.current) return;

    const dt = Math.min(delta, 0.1);
    const dampSpeed = 6.5;

    camera.position.x = THREE.MathUtils.damp(
      camera.position.x,
      goalPositionRef.current.x,
      dampSpeed,
      dt,
    );
    camera.position.y = THREE.MathUtils.damp(
      camera.position.y,
      goalPositionRef.current.y,
      dampSpeed,
      dt,
    );
    camera.position.z = THREE.MathUtils.damp(
      camera.position.z,
      goalPositionRef.current.z,
      dampSpeed,
      dt,
    );

    controls.target.x = THREE.MathUtils.damp(
      controls.target.x,
      goalTargetRef.current.x,
      dampSpeed,
      dt,
    );
    controls.target.y = THREE.MathUtils.damp(
      controls.target.y,
      goalTargetRef.current.y,
      dampSpeed,
      dt,
    );
    controls.target.z = THREE.MathUtils.damp(
      controls.target.z,
      goalTargetRef.current.z,
      dampSpeed,
      dt,
    );

    controls.update();

    const posDist = camera.position.distanceTo(goalPositionRef.current);
    const tgtDist = controls.target.distanceTo(goalTargetRef.current);
    if (posDist < 0.005 && tgtDist < 0.005) {
      camera.position.copy(goalPositionRef.current);
      controls.target.copy(goalTargetRef.current);
      controls.update();
      isTransitioningRef.current = false;
    }
  });

  const handleUserControlStart = () => {
    isTransitioningRef.current = false;
  };

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.06}
      minDistance={1.6}
      maxDistance={6.5}
      autoRotate={autoRotate}
      autoRotateSpeed={0.65}
      onStart={handleUserControlStart}
    />
  );
}
