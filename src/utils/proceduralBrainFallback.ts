import * as THREE from 'three';
import { BRAIN_REGIONS } from '../data/brainAtlas';
import type { BrainRegionId } from '../types/neuro';

export interface ProceduralBrainFallbackData {
  cortexShells: {
    cortex_shell_left: THREE.BufferGeometry;
    cortex_shell_right: THREE.BufferGeometry;
  };
  regionGeometries: Record<BrainRegionId, THREE.BufferGeometry>;
}

/**
 * Merge multiple BufferGeometries (position + normal + indices) into a single BufferGeometry.
 */
function mergeBufferGeometries(geometries: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geometries.map((g) => (g.index ? g.toNonIndexed() : g));

  let totalVertices = 0;
  for (const g of nonIndexed) {
    const pos = g.getAttribute('position');
    totalVertices += pos.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);

  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.getAttribute('normal')) {
      g.computeVertexNormals();
    }
    const posAttr = g.getAttribute('position');
    const normAttr = g.getAttribute('normal');
    for (let i = 0; i < posAttr.count; i++) {
      const dst = (offset + i) * 3;
      positions[dst] = posAttr.getX(i);
      positions[dst + 1] = posAttr.getY(i);
      positions[dst + 2] = posAttr.getZ(i);
      normals[dst] = normAttr.getX(i);
      normals[dst + 1] = normAttr.getY(i);
      normals[dst + 2] = normAttr.getZ(i);
    }
    offset += posAttr.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/**
 * Deterministic multi-octave harmonic gyri/sulci displacement.
 */
function gyralFolding(x: number, y: number, z: number): number {
  const o1 = Math.sin(x * 8.5 + Math.cos(z * 6.2)) * Math.cos(y * 7.8 + Math.sin(x * 5.4));
  const o2 = 0.55 * Math.sin(z * 13.5 - y * 9.2 + x * 4.1);
  const o3 = 0.3 * Math.cos(x * 18.0 + y * 15.5 - z * 12.0);
  // Sharp sulcal crevices via abs ridge shaping
  const ridge = 1.0 - Math.abs(o1) * 0.65;
  return (o1 * 0.55 + o2 * 0.45 + o3 * 0.35 + (ridge - 0.5) * 0.4) * 0.036;
}

/**
 * Build a single anatomically shaped cerebral hemisphere with longitudinal fissure,
 * temporal lobe bulge, frontal/occipital pole taper, and multi-octave gyri/sulci folds.
 */
function buildHemisphereShell(side: 'left' | 'right'): THREE.BufferGeometry {
  const sign = side === 'left' ? -1 : 1;
  const geom = new THREE.SphereGeometry(1, 52, 38);
  const pos = geom.getAttribute('position');
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);

    // Base unit sphere coords: nx, ny, nz
    const nx = v.x;
    const ny = v.y;
    const nz = v.z;

    // Flatten medial wall along the longitudinal fissure (x -> 0 side)
    const isMedial = sign * nx < 0;
    let x = isMedial
      ? sign * (0.045 + Math.abs(nx) * 0.08)
      : sign * (0.045 + Math.pow(Math.abs(nx), 0.86) * 0.96);

    // Anterior-posterior elongation (frontal +Z, occipital -Z)
    let z = nz * 1.32 - 0.14;
    let y = ny * 0.86 + 0.18;

    // Frontal pole gentle taper & elevation
    if (nz > 0.2) {
      const f = (nz - 0.2) / 0.8;
      x *= 1.0 - 0.18 * f * f;
      y += 0.06 * f * (1 - Math.max(0, -ny));
    }

    // Occipital pole backward sweep
    if (nz < -0.3) {
      const o = (-nz - 0.3) / 0.7;
      x *= 1.0 - 0.24 * o * o;
      z -= 0.1 * o;
      y -= 0.05 * o;
    }

    // Inferior flattening (orbital frontal + tentorial base)
    if (ny < -0.15) {
      const inf = (-ny - 0.15) / 0.85;
      y += inf * 0.22;
    }

    // Temporal lobe lateral-inferior bulge (lateral side, mid-anterior z, inferior y)
    const temporalMask =
      Math.exp(-Math.pow((z + 0.18) / 0.48, 2)) *
      Math.exp(-Math.pow((y + 0.06) / 0.36, 2)) *
      Math.max(0, sign * nx);
    x += sign * temporalMask * 0.22;
    y -= temporalMask * 0.16;
    z += temporalMask * 0.08;

    // Sylvian fissure indentation above temporal lobe
    const sylvianMask =
      Math.exp(-Math.pow((z - 0.02) / 0.36, 2)) *
      Math.exp(-Math.pow((y - 0.12) / 0.12, 2)) *
      Math.max(0, sign * nx);
    x -= sign * sylvianMask * 0.08;

    // Gyri / sulci harmonic displacement (attenuated on medial wall)
    const medialAtten = isMedial ? 0.25 : 1.0;
    const fold = gyralFolding(x, y, z) * medialAtten;
    const outDir = new THREE.Vector3(nx, ny, nz).normalize();
    x += outDir.x * fold;
    y += outDir.y * fold;
    z += outDir.z * fold;

    pos.setXYZ(i, x, y, z);
  }

  pos.needsUpdate = true;
  geom.computeVertexNormals();
  geom.computeBoundingSphere();
  return geom;
}

/**
 * Build a folded cortical parcellation patch centered on a BrainRegion coordinate.
 */
function buildCorticalPatch(regionId: BrainRegionId): THREE.BufferGeometry {
  const region = BRAIN_REGIONS[regionId];
  const [cx, cy, cz] = region.position;

  const isWideBilateral =
    regionId === 'occipital_bilateral' ||
    regionId === 'pcc_precuneus' ||
    regionId === 'mpfc_dmn' ||
    regionId === 'acc';

  const makeBlob = (center: [number, number, number], radii: [number, number, number]) => {
    const g = new THREE.SphereGeometry(1, 22, 16);
    const pos = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const px = center[0] + v.x * radii[0];
      const py = center[1] + v.y * radii[1];
      const pz = center[2] + v.z * radii[2];
      const fold = gyralFolding(px, py, pz) * 0.7;
      pos.setXYZ(i, px + v.x * fold, py + v.y * fold, pz + v.z * fold);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return g;
  };

  if (isWideBilateral && regionId === 'occipital_bilateral') {
    return mergeBufferGeometries([
      makeBlob([-0.24, cy, cz], [0.22, 0.24, 0.2]),
      makeBlob([0.24, cy, cz], [0.22, 0.24, 0.2]),
    ]);
  }

  if (isWideBilateral && regionId === 'pcc_precuneus') {
    return mergeBufferGeometries([
      makeBlob([-0.14, cy, cz], [0.14, 0.2, 0.2]),
      makeBlob([0.14, cy, cz], [0.14, 0.2, 0.2]),
    ]);
  }

  if (regionId === 'mpfc_dmn' || regionId === 'acc') {
    return makeBlob([cx, cy, cz], [0.15, 0.18, 0.2]);
  }

  return makeBlob([cx, cy, cz], [0.22, 0.19, 0.22]);
}

function buildHippocampusGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const x = sign * (0.36 + 0.07 * Math.sin(Math.PI * Math.pow(t, 0.85)));
      const y = -0.03 - 0.24 * Math.pow(t, 0.9) + 0.05 * Math.sin(Math.PI * t);
      const z = -0.54 + 0.42 * t;
      pts.push(new THREE.Vector3(x, y, z));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    parts.push(new THREE.TubeGeometry(curve, 24, 0.058, 12, false));
  }
  return mergeBufferGeometries(parts);
}

function buildAmygdalaGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const g = new THREE.SphereGeometry(0.08, 18, 14);
    g.scale(1.05, 0.95, 1.0);
    g.translate(sign * 0.33, -0.255, -0.045);
    parts.push(g);
  }
  return mergeBufferGeometries(parts);
}

function buildBasalGangliaGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    // Lentiform nucleus (putamen + globus pallidus)
    const putamen = new THREE.SphereGeometry(0.14, 20, 14);
    putamen.scale(0.85, 1.05, 1.35);
    putamen.translate(sign * 0.34, 0.04, 0.03);
    parts.push(putamen);

    // Caudate C-arch
    const caudateCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sign * 0.19, 0.09, 0.24),
      new THREE.Vector3(sign * 0.21, 0.24, 0.02),
      new THREE.Vector3(sign * 0.24, 0.18, -0.24),
    ]);
    parts.push(new THREE.TubeGeometry(caudateCurve, 18, 0.052, 10, false));
  }
  return mergeBufferGeometries(parts);
}

function buildNucleusAccumbensGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const g = new THREE.SphereGeometry(0.068, 16, 12);
    g.scale(0.95, 0.88, 1.15);
    g.translate(sign * 0.15, -0.09, 0.165);
    parts.push(g);
  }
  return mergeBufferGeometries(parts);
}

function buildThalamusGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const g = new THREE.SphereGeometry(0.14, 20, 14);
    g.scale(0.95, 0.92, 1.38);
    g.translate(sign * 0.165, 0.11, -0.27);
    parts.push(g);
  }
  return mergeBufferGeometries(parts);
}

function buildCerebellumGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (const sign of [-1, 1]) {
    const g = new THREE.SphereGeometry(0.32, 28, 20);
    const pos = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      // Horizontal cerebellar folia striations
      const folia = 1.0 + 0.035 * Math.sin(v.y * 28.0);
      pos.setXYZ(
        i,
        v.x * 0.96 * folia + sign * 0.3,
        v.y * 0.72 * folia - 0.51,
        v.z * 0.94 * folia - 0.88,
      );
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    parts.push(g);
  }
  // Vermis bridge
  const vermis = new THREE.SphereGeometry(0.18, 16, 12);
  vermis.scale(0.75, 0.85, 1.15);
  vermis.translate(0, -0.49, -0.88);
  parts.push(vermis);

  return mergeBufferGeometries(parts);
}

function buildBrainstemGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.14, -0.32),
    new THREE.Vector3(0, -0.34, -0.35),
    new THREE.Vector3(0, -0.56, -0.4),
    new THREE.Vector3(0, -0.82, -0.45),
  ]);
  const g = new THREE.TubeGeometry(curve, 20, 0.135, 16, false);
  const pos = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Pons anterior bulge around y = -0.38
    const ponsBulge = Math.exp(-Math.pow((v.y + 0.38) / 0.12, 2)) * 0.06;
    // Lower medulla taper
    const taper = v.y < -0.52 ? 0.78 : 1.0;
    pos.setXYZ(i, v.x * taper, v.y, v.z + (v.z > -0.36 ? ponsBulge : 0));
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function buildCorpusCallosumGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0.34), // Rostrum / Genu
    new THREE.Vector3(0, 0.25, 0.3),
    new THREE.Vector3(0, 0.32, 0.05), // Body
    new THREE.Vector3(0, 0.29, -0.25),
    new THREE.Vector3(0, 0.17, -0.46), // Splenium
  ]);
  const g = new THREE.TubeGeometry(curve, 28, 0.085, 14, false);
  g.scale(1.65, 0.85, 1.0);
  g.computeVertexNormals();
  return g;
}

let cachedFallback: ProceduralBrainFallbackData | null = null;

/**
 * Synchronously generate (and cache) the procedural anatomical fallback brain meshes.
 * Produces dual gyral/sulcal-folded cerebral hemispheres plus all 24 BrainRegionId meshes.
 */
export function getProceduralBrainFallback(): ProceduralBrainFallbackData {
  if (cachedFallback) {
    return cachedFallback;
  }

  const cortexShells = {
    cortex_shell_left: buildHemisphereShell('left'),
    cortex_shell_right: buildHemisphereShell('right'),
  };

  const regionGeometries: Record<BrainRegionId, THREE.BufferGeometry> = {
    dlpfc_left: buildCorticalPatch('dlpfc_left'),
    dlpfc_right: buildCorticalPatch('dlpfc_right'),
    broca_left: buildCorticalPatch('broca_left'),
    prefrontal_assoc_right: buildCorticalPatch('prefrontal_assoc_right'),
    mpfc_dmn: buildCorticalPatch('mpfc_dmn'),
    acc: buildCorticalPatch('acc'),
    motor_left: buildCorticalPatch('motor_left'),
    motor_right: buildCorticalPatch('motor_right'),
    somatosensory_left: buildCorticalPatch('somatosensory_left'),
    somatosensory_right: buildCorticalPatch('somatosensory_right'),
    angular_left: buildCorticalPatch('angular_left'),
    tpj_right: buildCorticalPatch('tpj_right'),
    pcc_precuneus: buildCorticalPatch('pcc_precuneus'),
    wernicke_left: buildCorticalPatch('wernicke_left'),
    auditory_right: buildCorticalPatch('auditory_right'),
    occipital_bilateral: buildCorticalPatch('occipital_bilateral'),
    hippocampus: buildHippocampusGeometry(),
    amygdala: buildAmygdalaGeometry(),
    basal_ganglia: buildBasalGangliaGeometry(),
    nucleus_accumbens: buildNucleusAccumbensGeometry(),
    thalamus: buildThalamusGeometry(),
    cerebellum: buildCerebellumGeometry(),
    brainstem: buildBrainstemGeometry(),
    corpus_callosum: buildCorpusCallosumGeometry(),
  };

  cachedFallback = { cortexShells, regionGeometries };
  return cachedFallback;
}
