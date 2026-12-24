import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { BRAIN_REGION_LIST, BRAIN_REGIONS } from '../../data/brainAtlas';
import type { BrainRegionId, RegionNeuroState } from '../../types/neuro';
import {
  getRegionColorPalette,
  HEMISPHERE_SHELL_COLORS,
} from '../../utils/brainColors';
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
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

const NOOP_RAYCAST = (): void => {
  // Outer shells and decorative halos never intercept pointer hits
};

// Minimal matte ceramic Fresnel edge shader (neutral silver-graphite, zero neon blue)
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
    float edge = smoothstep(0.22, 0.94, fresnel);
    vec3 color = mix(uCoreColor, uRimColor, edge);
    float alpha = mix(0.025, uOpacity, edge);
    gl_FragColor = vec4(color, alpha);
  }
`;

const SHARED_NODE_CORE = new THREE.SphereGeometry(0.044, 24, 24);
const SHARED_NODE_HALO = new THREE.SphereGeometry(0.105, 24, 24);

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
  const coreMatRefs = useRef<Partial<Record<BrainRegionId, THREE.MeshBasicMaterial>>>({});
  const haloRefs = useRef<Partial<Record<BrainRegionId, THREE.Mesh>>>({});

  // Only illuminate the top 4 focal regions so a task never floods an entire hemisphere.
  const activeFocalIds = useMemo(() => {
    const sorted = BRAIN_REGION_LIST.map((r) => ({
      id: r.id,
      act: regionStates[r.id]?.currentActivation ?? 0,
    }))
      .filter((item) => item.act > 0.05)
      .sort((a, b) => b.act - a.act)
      .slice(0, 4);
    return new Set<BrainRegionId>(sorted.map((item) => item.id));
  }, [regionStates]);

  const leftFresnelMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: FRESNEL_VERTEX_SHADER,
        fragmentShader: FRESNEL_FRAGMENT_SHADER,
        uniforms: {
          uRimColor: { value: new THREE.Color(HEMISPHERE_SHELL_COLORS.left.rimColor) },
          uCoreColor: { value: new THREE.Color(HEMISPHERE_SHELL_COLORS.left.coreColor) },
          uPower: { value: 2.5 },
          uOpacity: { value: HEMISPHERE_SHELL_COLORS.left.rimOpacity },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.FrontSide,
      }),
    [],
  );

  const rightFresnelMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: FRESNEL_VERTEX_SHADER,
        fragmentShader: FRESNEL_FRAGMENT_SHADER,
        uniforms: {
          uRimColor: { value: new THREE.Color(HEMISPHERE_SHELL_COLORS.right.rimColor) },
          uCoreColor: { value: new THREE.Color(HEMISPHERE_SHELL_COLORS.right.coreColor) },
          uPower: { value: 2.5 },
          uOpacity: { value: HEMISPHERE_SHELL_COLORS.right.rimOpacity },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        side: THREE.FrontSide,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      leftFresnelMaterial.dispose();
      rightFresnelMaterial.dispose();
    };
  }, [leftFresnelMaterial, rightFresnelMaterial]);

  useEffect(() => {
    document.body.style.cursor = hoveredRegionId ? 'pointer' : 'auto';
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hoveredRegionId]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();

    for (const region of BRAIN_REGION_LIST) {
      const id = region.id;
      const isFocal = activeFocalIds.has(id);
      const activation = regionStates[id]?.currentActivation ?? 0;
      const coreMat = coreMatRefs.current[id];
      const halo = haloRefs.current[id];

      if (coreMat) {
        const pulse =
          isFocal && isFocusTimerRunning ? 0.14 * Math.sin(t * 2.8) : 0;
        coreMat.opacity = isFocal
          ? Math.min(0.95, 0.28 + activation * 0.65 + pulse)
          : 0;
      }

      if (halo) {
        if (isFocal) {
          const baseScale = 0.72 + activation * 0.52;
          const breath = isFocusTimerRunning ? 0.08 * Math.sin(t * 2.6) : 0.025 * Math.sin(t * 1.4);
          halo.scale.setScalar(baseScale + breath);
        }
      }
    }
  });

  // Only allow selecting / hovering actively firing regions (no dormant explanations)
  const pickActiveRegion = (
    e: ThreeEvent<PointerEvent | MouseEvent>,
  ): BrainRegionId | null => {
    const activeHit = e.intersections.find((hit) => {
      const rid = hit.object.userData?.regionId as BrainRegionId | undefined;
      return rid !== undefined && activeFocalIds.has(rid);
    });
    return activeHit ? (activeHit.object.userData.regionId as BrainRegionId) : null;
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    const hitId = pickActiveRegion(e);
    if (!hitId) return;
    e.stopPropagation();
    onSelectRegion(hitId);
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    const hitId = pickActiveRegion(e);
    if (hitId) {
      e.stopPropagation();
      if (hoveredRegionId !== hitId) {
        setHoveredRegionId(hitId);
        onSelectRegion(hitId);
      }
    } else if (hoveredRegionId !== null) {
      setHoveredRegionId(null);
      onSelectRegion(null);
    }
  };

  const handlePointerOut = () => {
    if (hoveredRegionId !== null) {
      setHoveredRegionId(null);
      onSelectRegion(null);
    }
  };

  return (
    <group
      name="brain_atlas_group"
      onClick={handleClick}
      onPointerMove={handlePointerMove}
      onPointerOut={handlePointerOut}
    >
      {/* Dual-hemisphere dark architectural cortical shells (Left = Blue, Right = Green) */}
      {geometries.shells.map(({ name, geometry }) => {
        const isRight = name.toLowerCase().includes('right');
        const shellColors = isRight
          ? HEMISPHERE_SHELL_COLORS.right
          : HEMISPHERE_SHELL_COLORS.left;
        return (
          <group key={name}>
            <mesh name={name} geometry={geometry} raycast={NOOP_RAYCAST} renderOrder={4}>
              <meshPhysicalMaterial
                color={shellColors.baseColor}
                opacity={0.44}
                transparent
                depthWrite={false}
                roughness={0.62}
                metalness={0.08}
                clearcoat={0.18}
                clearcoatRoughness={0.55}
                side={THREE.FrontSide}
              />
            </mesh>
            <mesh
              name={`${name}_fresnel`}
              geometry={geometry}
              material={isRight ? rightFresnelMaterial : leftFresnelMaterial}
              raycast={NOOP_RAYCAST}
              renderOrder={5}
            />
          </group>
        );
      })}

      {/* Subtle internal anatomical tint colored by hemisphere (positive) or rose (negative) */}
      {BRAIN_REGION_LIST.map((region) => {
        const geometry = geometries.regions[region.id];
        if (!geometry) return null;

        const isFocal = activeFocalIds.has(region.id);
        const state = regionStates[region.id];
        const activation = state?.currentActivation ?? 0;
        const palette = getRegionColorPalette(
          region.hemisphere,
          state?.activationPolarity ?? 'positive',
        );

        return (
          <mesh
            key={region.id}
            name={`region_${region.id}`}
            geometry={geometry}
            userData={{ regionId: region.id }}
            renderOrder={region.isSubcortical ? 2 : 3}
          >
            <meshStandardMaterial
              color={isFocal ? palette.meshColor : '#27272a'}
              emissive={isFocal ? palette.emissiveColor : '#000000'}
              emissiveIntensity={isFocal ? 0.1 + activation * 0.18 : 0}
              roughness={0.75}
              metalness={0.05}
              transparent
              opacity={
                isFocal
                  ? 0.1 + activation * 0.14
                  : region.isSubcortical
                    ? 0.14
                    : 0.0
              }
              depthWrite={region.isSubcortical}
            />
          </mesh>
        );
      })}

      {/* Pinpoint focal activation beacons ONLY at top active hubs */}
      {BRAIN_REGION_LIST.map((region) => {
        const isFocal = activeFocalIds.has(region.id);
        if (!isFocal) return null;
        const state = regionStates[region.id];
        const activation = state?.currentActivation ?? 0;
        const isSelected = selectedRegionId === region.id;
        const palette = getRegionColorPalette(
          region.hemisphere,
          state?.activationPolarity ?? 'positive',
        );
        const coreColor = new THREE.Color(palette.coreColor).multiplyScalar(
          1.15 + activation * 0.35 + (isSelected ? 0.25 : 0),
        );

        return (
          <group
            key={`focal_${region.id}`}
            position={region.position}
          >
            <mesh
              geometry={SHARED_NODE_CORE}
              userData={{ regionId: region.id }}
              renderOrder={6}
            >
              <meshBasicMaterial
                ref={(mat) => {
                  if (mat) coreMatRefs.current[region.id] = mat;
                  else delete coreMatRefs.current[region.id];
                }}
                color={coreColor}
                transparent
                opacity={0.28 + activation * 0.65}
                depthWrite={false}
                toneMapped={false}
              />
            </mesh>
            <mesh
              ref={(el) => {
                if (el) haloRefs.current[region.id] = el;
                else delete haloRefs.current[region.id];
              }}
              geometry={SHARED_NODE_HALO}
              raycast={NOOP_RAYCAST}
              renderOrder={5}
            >
              <meshBasicMaterial
                color={palette.haloColor}
                transparent
                opacity={0.08 + activation * 0.14}
                depthWrite={false}
                blending={THREE.AdditiveBlending}
              />
            </mesh>
          </group>
        );
      })}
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
