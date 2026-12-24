import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { BrainRegionId, RegionNeuroState } from '../../types/neuro';
import { HEMISPHERE_SHELL_COLORS } from '../../utils/brainColors';

export interface BrainBaseProps {
  regionStates: Record<BrainRegionId, RegionNeuroState>;
}

const NOOP_RAYCAST = (): void => {
  // Base pedestal never intercepts brain region hover/click events
};

// Centered under the cortical & subcortical bounding box (x: 0, z: -0.26).
// Lowest GLB vertex in brain_subcortical.glb is y = -0.921; brainstem sits at (0, -0.42, -0.36).
const BASE_CENTER_Z = -0.26;
const STEM_Z = -0.36;

export function BrainBase({ regionStates }: BrainBaseProps) {
  const hasNegativeActive = useMemo(
    () =>
      Object.values(regionStates).some(
        (s) => s.currentActivation > 0.05 && s.activationPolarity === 'negative',
      ),
    [regionStates],
  );

  // Build radial ground vignette texture once and dispose on unmount
  const vignetteTexture = useMemo(() => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const grad = ctx.createRadialGradient(
        size / 2,
        size / 2,
        size * 0.08,
        size / 2,
        size / 2,
        size * 0.5,
      );
      grad.addColorStop(0, 'rgba(30, 41, 59, 0.34)');
      grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.16)');
      grad.addColorStop(1, 'rgba(6, 6, 8, 0.0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }, []);

  useEffect(() => {
    return () => {
      vignetteTexture.dispose();
    };
  }, [vignetteTexture]);

  // Note: rotating RingGeometry(-Math.PI/2 around X) maps +X -> right, -X -> left,
  // and +Y -> -Z (posterior). Using thetaStart=Math.PI/2..3*Math.PI/2 draws the LEFT half;
  // thetaStart=-Math.PI/2..Math.PI/2 draws the RIGHT half.
  return (
    <group name="brain_pedestal_base" raycast={NOOP_RAYCAST}>
      {/* Slender anodized support mount rising directly to the brainstem centerline */}
      <mesh
        position={[0, -0.965, STEM_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <cylinderGeometry args={[0.028, 0.052, 0.21, 32]} />
        <meshStandardMaterial
          color="#1f242d"
          roughness={0.34}
          metalness={0.78}
        />
      </mesh>

      {/* Collar ring where the stem meets the brainstem */}
      <mesh
        position={[0, -0.865, STEM_Z]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <torusGeometry args={[0.042, 0.008, 16, 36]} />
        <meshStandardMaterial
          color="#52525b"
          roughness={0.28}
          metalness={0.85}
        />
      </mesh>

      {/* Lower stem flange seated into the upper disc */}
      <mesh
        position={[0, -1.06, STEM_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <cylinderGeometry args={[0.14, 0.19, 0.028, 40]} />
        <meshStandardMaterial
          color="#181b22"
          roughness={0.38}
          metalness={0.68}
        />
      </mesh>

      {/* Upper architectural specimen disc */}
      <mesh
        position={[0, -1.095, BASE_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={0}
      >
        <cylinderGeometry args={[1.0, 1.04, 0.045, 72]} />
        <meshPhysicalMaterial
          color="#0f1116"
          roughness={0.36}
          metalness={0.42}
          clearcoat={0.35}
          clearcoatRoughness={0.38}
        />
      </mesh>

      {/* Crisp chamfer trim ring around upper disc */}
      <mesh
        position={[0, -1.073, BASE_CENTER_Z]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <torusGeometry args={[1.0, 0.0055, 12, 96]} />
        <meshStandardMaterial
          color={hasNegativeActive ? '#fb7185' : '#3f4450'}
          emissive={hasNegativeActive ? '#f43f5e' : '#000000'}
          emissiveIntensity={hasNegativeActive ? 0.35 : 0}
          roughness={0.3}
          metalness={0.8}
        />
      </mesh>

      {/* Dual-hemisphere etched surface arcs: Left = Blue, Right = Green */}
      <mesh
        position={[0, -1.071, BASE_CENTER_Z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <ringGeometry args={[0.885, 0.905, 64, 1, Math.PI / 2, Math.PI]} />
        <meshBasicMaterial
          color={HEMISPHERE_SHELL_COLORS.left.rimColor}
          transparent
          opacity={0.48}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh
        position={[0, -1.071, BASE_CENTER_Z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <ringGeometry args={[0.885, 0.905, 64, 1, -Math.PI / 2, Math.PI]} />
        <meshBasicMaterial
          color={HEMISPHERE_SHELL_COLORS.right.rimColor}
          transparent
          opacity={0.48}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Subtle sagittal midline hairline bisecting the base deck */}
      <mesh
        position={[0, -1.0705, BASE_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <boxGeometry args={[0.008, 0.002, 1.72]} />
        <meshBasicMaterial
          color="#52525b"
          transparent
          opacity={0.45}
          depthWrite={false}
        />
      </mesh>

      {/* Lower stepped wide pedestal plinth */}
      <mesh
        position={[0, -1.158, BASE_CENTER_Z]}
        raycast={NOOP_RAYCAST}
        renderOrder={0}
      >
        <cylinderGeometry args={[1.19, 1.25, 0.068, 72]} />
        <meshStandardMaterial
          color="#0a0c10"
          roughness={0.55}
          metalness={0.3}
        />
      </mesh>

      {/* Outer subtle graphite hairline ring */}
      <mesh
        position={[0, -1.123, BASE_CENTER_Z]}
        rotation={[Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={1}
      >
        <torusGeometry args={[1.19, 0.004, 10, 96]} />
        <meshBasicMaterial
          color={hasNegativeActive ? '#f43f5e' : '#333842'}
          transparent
          opacity={hasNegativeActive ? 0.55 : 0.45}
        />
      </mesh>

      {/* Soft radial contact sheen grounding the pedestal */}
      <mesh
        position={[0, -1.195, BASE_CENTER_Z]}
        rotation={[-Math.PI / 2, 0, 0]}
        raycast={NOOP_RAYCAST}
        renderOrder={-1}
      >
        <planeGeometry args={[3.4, 3.4]} />
        <meshBasicMaterial
          map={vignetteTexture}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}
