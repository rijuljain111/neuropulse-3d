import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { BRAIN_REGION_LIST, BRAIN_REGIONS } from '../../data/brainAtlas';
import type { BrainRegionId, RegionNeuroState } from '../../types/neuro';
import { getProceduralBrainFallback } from '../../utils/proceduralBrainFallback';

export interface BrainModelProps {
  regionStates: Record<BrainRegionId, RegionNeuroState>;
  selectedRegionId: BrainRegionId | null;
  onSelectRegion: (regionId: BrainRegionId | null) => void;
  isFocusTimerRunning: boolean;
}

interface ExtractedBrainGeometries {
  shells: Array<{ name: string; geometry: THREE.BufferGeometry }>;
  regions: Partial<Record<BrainRegionId, THREE.BufferGeometry>>;
}

interface ErrorBoundaryProps {
  fallback: React.ReactNode;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown): void {
    console.warn('[NeuroPulse] Falling back to procedural anatomical brain mesh:', error);
  }

  render(): React.ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

const NOOP_RAYCAST = (): void => {
  // Intentionally disabled so outer cortex shells never block clicking deep regions
};

function collectMeshesFromRoot(
  root: THREE.Object3D,
  shells: Array<{ name: string; geometry: THREE.BufferGeometry }>,
  regions: Partial<Record<BrainRegionId, THREE.BufferGeometry>>,
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const name = obj.name || '';
    if (name.startsWith('cortex_shell_')) {
      shells.push({ name, geometry: obj.geometry });
    } else if (name.startsWith('region_')) {
      const id = name.slice('region_'.length) as BrainRegionId;
      if (id in BRAIN_REGIONS) {
        regions[id] = obj.geometry;
      }
    }
  });
}

function BrainMeshesView({
  geometries,
  regionStates,
  selectedRegionId,
  onSelectRegion,
  isFocusTimerRunning,
}: BrainModelProps & { geometries: ExtractedBrainGeometries }) {
  const [hoveredRegionId, setHoveredRegionId] = useState<BrainRegionId | null>(null);
  const materialRefs = useRef<Partial<Record<BrainRegionId, THREE.MeshPhysicalMaterial>>>({});
  const selectionRingRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    document.body.style.cursor = hoveredRegionId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredRegionId]);

  // Smooth HDR glow + Focus Timer real-time pulsing
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    for (const region of BRAIN_REGION_LIST) {
      const id = region.id;
      const mat = materialRefs.current[id];
      if (!mat) continue;

      const state = regionStates[id];
      const activation = state?.currentActivation ?? 0;
      const synapticStrength = state?.synapticStrength ?? 0.15;
      const isActive = activation > 0;
      const isSelected = selectedRegionId === id;
      const isHovered = hoveredRegionId === id;

      let emissiveIntensity: number;
      if (isActive) {
        emissiveIntensity =
          1.15 + activation * 1.45 + Math.min(synapticStrength, 2) * 0.25;
        if (isFocusTimerRunning) {
          emissiveIntensity += 0.45 * Math.sin(t * 4.5);
        }
      } else {
        emissiveIntensity = region.isSubcortical ? 0.16 : 0.08;
      }

      if (isSelected) {
        emissiveIntensity = Math.max(emissiveIntensity + 0.65, 1.35);
      } else if (isHovered) {
        emissiveIntensity = Math.max(emissiveIntensity + 0.35, 0.95);
      }

      mat.emissiveIntensity = Math.max(0.05, emissiveIntensity);
    }

    if (selectionRingRef.current) {
      const s = 1 + 0.08 * Math.sin(t * 3.6);
      selectionRingRef.current.scale.set(s, s, s);
      selectionRingRef.current.rotation.z = t * 0.65;
    }
  });

  const pickRegionFromEvent = (e: ThreeEvent<PointerEvent | MouseEvent>): BrainRegionId | null => {
    const regionHits = e.intersections.filter(
      (hit) => typeof hit.object.userData?.regionId === 'string',
    );
    if (regionHits.length === 0) return null;

    // Prefer the first active region intersected along the ray so dormant cortex
    // patches never shadow glowing subcortical nuclei underneath.
    const activeHit = regionHits.find((hit) => {
      const rid = hit.object.userData.regionId as BrainRegionId;
      return (regionStates[rid]?.currentActivation ?? 0) > 0;
    });

    const chosen = activeHit ?? regionHits[0];
    return chosen.object.userData.regionId as BrainRegionId;
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const hitId = pickRegionFromEvent(e);
    if (!hitId) return;
    e.stopPropagation();
    onSelectRegion(hitId);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const hitId = pickRegionFromEvent(e);
    if (hitId) {
      e.stopPropagation();
      if (hoveredRegionId !== hitId) {
        setHoveredRegionId(hitId);
      }
    } else if (hoveredRegionId !== null) {
      setHoveredRegionId(null);
    }
  };

  const handlePointerOut = () => {
    if (hoveredRegionId !== null) {
      setHoveredRegionId(null);
    }
  };

  const selectedRegion = selectedRegionId ? BRAIN_REGIONS[selectedRegionId] : null;

  return (
    <group
      name="brain_atlas_group"
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    >
      {/* Translucent glassmorphic cortical shell + wireframe accent (raycast disabled) */}
      {geometries.shells.map(({ name, geometry }) => (
        <group key={name}>
          <mesh name={name} geometry={geometry} raycast={NOOP_RAYCAST} renderOrder={4}>
            <meshPhysicalMaterial
              color="#10203a"
              opacity={0.16}
              transparent
              depthWrite={false}
              roughness={0.18}
              metalness={0.05}
              clearcoat={0.9}
              clearcoatRoughness={0.15}
              emissive="#0ea5e9"
              emissiveIntensity={0.08}
              side={THREE.FrontSide}
            />
          </mesh>
          <mesh name={`${name}_wireframe`} geometry={geometry} raycast={NOOP_RAYCAST} renderOrder={5}>
            <meshBasicMaterial
              color="#38bdf8"
              opacity={0.055}
              transparent
              depthWrite={false}
              wireframe
              toneMapped={false}
            />
          </mesh>
        </group>
      ))}

      {/* Segmented Cortical & Subcortical Brain Regions */}
      {BRAIN_REGION_LIST.map((region) => {
        const geometry = geometries.regions[region.id];
        if (!geometry) return null;

        const state = regionStates[region.id];
        const activation = state?.currentActivation ?? 0;
        const synapticStrength = state?.synapticStrength ?? 0.15;
        const isActive = activation > 0;
        const isSelected = selectedRegionId === region.id;
        const isHovered = hoveredRegionId === region.id;

        const baseOpacity = isActive
          ? region.isSubcortical
            ? 0.84 + activation * 0.14
            : 0.6 + activation * 0.3
          : region.isSubcortical
            ? 0.38
            : 0.09;

        const opacity = isSelected
          ? Math.max(baseOpacity, 0.88)
          : isHovered
            ? Math.max(baseOpacity, 0.52)
            : baseOpacity;

        const initialEmissiveIntensity = isActive
          ? 1.15 + activation * 1.45 + Math.min(synapticStrength, 2) * 0.25
          : region.isSubcortical
            ? 0.16
            : 0.08;

        return (
          <mesh
            key={region.id}
            name={`region_${region.id}`}
            geometry={geometry}
            userData={{ regionId: region.id }}
            renderOrder={region.isSubcortical ? 2 : isActive ? 3 : 1}
          >
            <meshPhysicalMaterial
              ref={(mat) => {
                if (mat) {
                  materialRefs.current[region.id] = mat;
                } else {
                  delete materialRefs.current[region.id];
                }
              }}
              color={isActive || isSelected ? region.color : region.isSubcortical ? '#1e293b' : '#0f172a'}
              emissive={region.color}
              emissiveIntensity={initialEmissiveIntensity}
              roughness={region.isSubcortical ? 0.26 : 0.34}
              metalness={0.08}
              clearcoat={isActive ? 0.55 : 0.2}
              transparent
              opacity={opacity}
              depthWrite={region.isSubcortical || isActive || isSelected}
              toneMapped={false}
            />
          </mesh>
        );
      })}

      {/* Subtle selection indicator ring centered on the selected region */}
      {selectedRegion && (
        <mesh
          ref={selectionRingRef}
          position={selectedRegion.position}
          raycast={NOOP_RAYCAST}
          renderOrder={6}
        >
          <torusGeometry args={[0.16, 0.008, 12, 48]} />
          <meshBasicMaterial
            color={selectedRegion.color}
            transparent
            opacity={0.9}
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      )}
    </group>
  );
}

function BrainModelGLTF(props: BrainModelProps) {
  const cortexGltf = useGLTF('/models/brain_cortex.glb');
  const subcorticalGltf = useGLTF('/models/brain_subcortical.glb');

  const geometries = useMemo<ExtractedBrainGeometries>(() => {
    const shells: Array<{ name: string; geometry: THREE.BufferGeometry }> = [];
    const regions: Partial<Record<BrainRegionId, THREE.BufferGeometry>> = {};

    collectMeshesFromRoot(cortexGltf.scene, shells, regions);
    collectMeshesFromRoot(subcorticalGltf.scene, shells, regions);

    // Fill any missing region geometries safely from procedural fallback
    const fallback = getProceduralBrainFallback();
    if (shells.length === 0) {
      shells.push(
        { name: 'cortex_shell_left', geometry: fallback.cortexShells.cortex_shell_left },
        { name: 'cortex_shell_right', geometry: fallback.cortexShells.cortex_shell_right },
      );
    }
    for (const region of BRAIN_REGION_LIST) {
      if (!regions[region.id]) {
        regions[region.id] = fallback.regionGeometries[region.id];
      }
    }

    return { shells, regions };
  }, [cortexGltf.scene, subcorticalGltf.scene]);

  return <BrainMeshesView {...props} geometries={geometries} />;
}

function BrainModelFallback(props: BrainModelProps) {
  const geometries = useMemo<ExtractedBrainGeometries>(() => {
    const fallback = getProceduralBrainFallback();
    return {
      shells: [
        { name: 'cortex_shell_left', geometry: fallback.cortexShells.cortex_shell_left },
        { name: 'cortex_shell_right', geometry: fallback.cortexShells.cortex_shell_right },
      ],
      regions: fallback.regionGeometries,
    };
  }, []);

  return <BrainMeshesView {...props} geometries={geometries} />;
}

export function BrainModel(props: BrainModelProps) {
  useEffect(() => {
    useGLTF.preload('/models/brain_cortex.glb');
    useGLTF.preload('/models/brain_subcortical.glb');
  }, []);

  return (
    <ModelErrorBoundary fallback={<BrainModelFallback {...props} />}>
      <Suspense fallback={<BrainModelFallback {...props} />}>
        <BrainModelGLTF {...props} />
      </Suspense>
    </ModelErrorBoundary>
  );
}
