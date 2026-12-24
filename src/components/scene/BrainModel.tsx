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

const FRESNEL_VERTEX_SHADER = `
  varying vec3 vNormalWorld;
  varying vec3 vViewDirWorld;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vNormalWorld = normalize(mat3(modelMatrix) * normal);
    vViewDirWorld = normalize(cameraPosition - worldPos.xyz);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const FRESNEL_FRAGMENT_SHADER = `
  uniform vec3 uRimColor;
  uniform vec3 uCoreColor;
  uniform float uPower;
  uniform float uOpacity;

  varying vec3 vNormalWorld;
  varying vec3 vViewDirWorld;

  void main() {
    float ndotv = abs(dot(normalize(vNormalWorld), normalize(vViewDirWorld)));
    float fresnel = pow(1.0 - clamp(ndotv, 0.0, 1.0), uPower);
    float ridge = smoothstep(0.18, 0.92, fresnel);
    vec3 color = mix(uCoreColor, uRimColor, ridge);
    float alpha = mix(0.035, uOpacity, ridge);
    gl_FragColor = vec4(color, alpha);
  }
`;

function mapAccentColor(hex: '#00f0ff' | '#a855f7' | '#fbbf24'): string {
  if (hex === '#a855f7') return '#a78bfa';
  if (hex === '#fbbf24') return '#f59e0b';
  return '#22d3ee';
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

  const fresnelMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: FRESNEL_VERTEX_SHADER,
        fragmentShader: FRESNEL_FRAGMENT_SHADER,
        uniforms: {
          uRimColor: { value: new THREE.Color('#7dd3fc') },
          uCoreColor: { value: new THREE.Color('#0c1b33') },
          uPower: { value: 2.35 },
          uOpacity: { value: 0.42 },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      fresnelMaterial.dispose();
    };
  }, [fresnelMaterial]);

  useEffect(() => {
    document.body.style.cursor = hoveredRegionId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredRegionId]);

  // Smooth HDR glow + Focus Timer real-time pulsing; calm monochrome when dormant
  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    for (const region of BRAIN_REGION_LIST) {
      const id = region.id;
      const mat = materialRefs.current[id];
      if (!mat) continue;

      const state = regionStates[id];
      const activation = state?.currentActivation ?? 0;
      const synapticStrength = state?.synapticStrength ?? 0.15;
      const isActive = activation > 0.01;
      const isSelected = selectedRegionId === id;
      const isHovered = hoveredRegionId === id;

      let emissiveIntensity: number;
      if (isActive) {
        emissiveIntensity =
          0.22 + activation * 1.1 + Math.min(synapticStrength, 2) * 0.12;
        if (isFocusTimerRunning) {
          emissiveIntensity += 0.28 * Math.sin(t * 3.8);
        }
      } else {
        emissiveIntensity = region.isSubcortical ? 0.025 : 0.0;
      }

      if (isSelected) {
        emissiveIntensity = Math.max(emissiveIntensity + 0.45, 0.85);
      } else if (isHovered) {
        emissiveIntensity = Math.max(emissiveIntensity + 0.25, 0.55);
      }

      mat.emissiveIntensity = Math.max(0.0, emissiveIntensity);
    }

    if (selectionRingRef.current) {
      const s = 1 + 0.06 * Math.sin(t * 3.2);
      selectionRingRef.current.scale.set(s, s, s);
      selectionRingRef.current.rotation.z = t * 0.55;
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
      {/* Sculpted dark frosted cortex + GLSL Fresnel silhouette rim glow (no fishnet wireframe) */}
      {geometries.shells.map(({ name, geometry }) => (
        <group key={name}>
          <mesh name={name} geometry={geometry} raycast={NOOP_RAYCAST} renderOrder={4}>
            <meshPhysicalMaterial
              color="#0d1b2e"
              opacity={0.28}
              transparent
              depthWrite={false}
              roughness={0.48}
              metalness={0.12}
              clearcoat={0.35}
              clearcoatRoughness={0.4}
              side={THREE.FrontSide}
            />
          </mesh>
          <mesh
            name={`${name}_fresnel`}
            geometry={geometry}
            material={fresnelMaterial}
            raycast={NOOP_RAYCAST}
            renderOrder={5}
          />
        </group>
      ))}

      {/* Segmented Cortical & Subcortical Brain Regions */}
      {BRAIN_REGION_LIST.map((region) => {
        const geometry = geometries.regions[region.id];
        if (!geometry) return null;

        const state = regionStates[region.id];
        const activation = state?.currentActivation ?? 0;
        const synapticStrength = state?.synapticStrength ?? 0.15;
        const isActive = activation > 0.01;
        const isSelected = selectedRegionId === region.id;
        const isHovered = hoveredRegionId === region.id;
        const accentColor = mapAccentColor(region.color);

        const baseOpacity = isActive
          ? region.isSubcortical
            ? 0.38 + activation * 0.5
            : 0.16 + activation * 0.56
          : region.isSubcortical
            ? 0.24
            : 0.015;

        const opacity = isSelected
          ? Math.max(baseOpacity, 0.78)
          : isHovered
            ? Math.max(baseOpacity, 0.42)
            : baseOpacity;

        const initialEmissiveIntensity = isActive
          ? 0.22 + activation * 1.1 + Math.min(synapticStrength, 2) * 0.12
          : region.isSubcortical
            ? 0.025
            : 0.0;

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
              color={isActive || isSelected || isHovered ? accentColor : region.isSubcortical ? '#1e2f4a' : '#112036'}
              emissive={isActive || isSelected || isHovered ? accentColor : '#0f172a'}
              emissiveIntensity={initialEmissiveIntensity}
              roughness={region.isSubcortical ? 0.34 : 0.42}
              metalness={0.08}
              clearcoat={isActive ? 0.35 : 0.1}
              transparent
              opacity={opacity}
              depthWrite={region.isSubcortical || (isActive && activation > 0.35) || isSelected}
              toneMapped={!isActive}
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
