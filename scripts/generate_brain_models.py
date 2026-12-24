#!/usr/bin/env python3
"""
NeuroPulse 3D — Bundled Anatomical 3D Brain Atlas Generator
============================================================
Generates:
  - public/models/brain_cortex.glb
  - public/models/brain_subcortical.glb

Uses ONLY Python stdlib + numpy + scipy (no nibabel, scikit-image, or trimesh).
Downloads nilearn==0.14.1 wheel and brainbrowser@2.3.0 tarball into a temporary
directory, extracts FreeSurfer fsaverage5 pial surfaces, BrainBrowser AAL-78
parcellation, BrainBrowser DBS subcortical nuclei, and MNI ICBM152 2009a GM/WM
templates, plus calibrated MNI-152 hippocampus, amygdala, and nucleus accumbens.
Temporary downloads are automatically deleted on completion.
"""

from __future__ import annotations

import base64
import gzip
import json
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import xml.etree.ElementTree as ET
import zipfile
import zlib
from pathlib import Path
from typing import Dict, List, Tuple

import numpy as np
from scipy import ndimage, sparse
from scipy.spatial import cKDTree

# MNI-152 (mm) -> Three.js scene scale
MNI_TO_SCENE_SCALE = 0.015
CORTICAL_INSET = 0.004

# AAL-78 ID sets mapped to our 16 cortical BrainRegionId nodes
CORTICAL_REGION_AAL: Dict[str, set[int]] = {
    "region_dlpfc_left": {3, 7},
    "region_dlpfc_right": {4, 8},
    "region_broca_left": {11, 13, 15},
    "region_prefrontal_assoc_right": {6, 10, 12, 14, 16},
    "region_mpfc_dmn": {5, 23, 24, 25, 26, 27, 28},
    "region_acc": {31, 32, 33, 34},
    "region_motor_left": {1, 19, 69},
    "region_motor_right": {2, 20, 70},
    "region_somatosensory_left": {57, 59},
    "region_somatosensory_right": {58, 60},
    "region_angular_left": {61, 63, 65},
    "region_tpj_right": {62, 64, 66},
    "region_pcc_precuneus": {35, 36, 67, 68},
    "region_wernicke_left": {79, 81, 83, 85, 87, 89},
    "region_auditory_right": {80, 82, 84, 86, 88, 90},
    "region_occipital_bilateral": set(range(43, 57)),
}


def mni_to_threejs(pts_mni: np.ndarray) -> np.ndarray:
    """
    Transform MNI-152 (X_right, Y_anterior, Z_superior) mm -> Three.js (x, y, z):
      x = MNI_X * 0.015  (Right = +X, Left = -X)
      y = MNI_Z * 0.015  (Superior = +Y, Inferior = -Y)
      z = MNI_Y * 0.015  (Anterior = +Z, Posterior = -Z)
    Note: swapping Y and Z has det = -1, so triangle winding MUST be fixed afterward.
    """
    pts = np.asarray(pts_mni, dtype=np.float32)
    out = np.empty_like(pts)
    out[:, 0] = pts[:, 0] * MNI_TO_SCENE_SCALE
    out[:, 1] = pts[:, 2] * MNI_TO_SCENE_SCALE
    out[:, 2] = pts[:, 1] * MNI_TO_SCENE_SCALE
    return out


def compute_signed_volume(verts: np.ndarray, faces: np.ndarray) -> float:
    """Signed volume * 1.0 of a triangle mesh (positive => outward CCW winding)."""
    v0 = verts[faces[:, 0]].astype(np.float64)
    v1 = verts[faces[:, 1]].astype(np.float64)
    v2 = verts[faces[:, 2]].astype(np.float64)
    return float(np.sum(np.cross(v0, v1) * v2) / 6.0)


def ensure_outward_winding(verts: np.ndarray, faces: np.ndarray, force_flip: bool | None = None) -> np.ndarray:
    """
    Ensure outward triangle winding after det=-1 reflection.
    If force_flip is None, uses signed volume > 0 check on closed meshes.
    """
    faces = np.asarray(faces, dtype=np.int32).copy()
    if force_flip is None:
        sv = compute_signed_volume(verts, faces)
        if sv < 0.0:
            faces = faces[:, [0, 2, 1]]
    elif force_flip:
        faces = faces[:, [0, 2, 1]]
    return faces


def compute_vertex_normals(verts: np.ndarray, faces: np.ndarray) -> np.ndarray:
    """Compute area-weighted smooth outward vertex normals."""
    v0 = verts[faces[:, 0]].astype(np.float64)
    v1 = verts[faces[:, 1]].astype(np.float64)
    v2 = verts[faces[:, 2]].astype(np.float64)
    face_normals = np.cross(v1 - v0, v2 - v0)

    vnorm = np.zeros((len(verts), 3), dtype=np.float64)
    np.add.at(vnorm, faces[:, 0], face_normals)
    np.add.at(vnorm, faces[:, 1], face_normals)
    np.add.at(vnorm, faces[:, 2], face_normals)

    lengths = np.linalg.norm(vnorm, axis=1, keepdims=True)
    lengths = np.where(lengths < 1e-12, 1.0, lengths)
    vnorm = (vnorm / lengths).astype(np.float32)
    return vnorm


def taubin_smooth(verts: np.ndarray, faces: np.ndarray, iterations: int = 12, lam: float = 0.52, mu: float = -0.54) -> np.ndarray:
    """Volume-preserving Taubin Laplacian smoothing using scipy.sparse."""
    n = len(verts)
    e0 = faces[:, [0, 1]]
    e1 = faces[:, [1, 2]]
    e2 = faces[:, [2, 0]]
    edges = np.vstack([e0, e1, e2])
    edges = np.vstack([edges, edges[:, [1, 0]]])
    # Deduplicate edges
    row = edges[:, 0]
    col = edges[:, 1]
    adj = sparse.csr_matrix((np.ones(len(row), dtype=np.float64), (row, col)), shape=(n, n))
    adj.data[:] = 1.0
    deg = np.asarray(adj.sum(axis=1)).ravel()
    deg = np.where(deg < 1.0, 1.0, deg)
    inv_deg = sparse.diags(1.0 / deg)
    w = inv_deg @ adj

    pts = verts.astype(np.float64).copy()
    for _ in range(iterations):
        pts = pts + lam * (w @ pts - pts)
        pts = pts + mu * (w @ pts - pts)
    return pts.astype(np.float32)


def extract_surface_from_mask(
    mask: np.ndarray,
    origin_mni: np.ndarray,
    step_mm: float,
    smooth_iters: int = 12,
) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """
    Extract a watertight, Taubin-smoothed surface mesh from a 3D binary mask
    using vectorized dual-grid surface-voxel boundary extraction.
    """
    # Keep largest connected component
    labeled, n_comp = ndimage.label(mask)
    if n_comp == 0:
        raise RuntimeError("Empty anatomical volume mask encountered.")
    sizes = np.bincount(labeled.ravel())[1:]
    largest_id = int(np.argmax(sizes)) + 1
    occ = labeled == largest_id

    # Pad by 1 voxel of False on all 6 faces
    pad = np.pad(occ, 1, mode="constant", constant_values=False)
    nx, ny, nz = pad.shape

    quads_list: List[np.ndarray] = []

    # Helper to encode 3D dual-grid corner coords into flat int64 IDs
    sy = nz + 1
    sx = (ny + 1) * sy

    def encode(vx: np.ndarray, vy: np.ndarray, vz: np.ndarray) -> np.ndarray:
        return (vx.astype(np.int64) * sx) + (vy.astype(np.int64) * sy) + vz.astype(np.int64)

    # +X faces
    i, j, k = np.nonzero(pad[:-1, :, :] & ~pad[1:, :, :])
    if len(i):
        q = np.stack([
            encode(i + 1, j, k),
            encode(i + 1, j + 1, k),
            encode(i + 1, j + 1, k + 1),
            encode(i + 1, j, k + 1),
        ], axis=1)
        quads_list.append(q)

    # -X faces
    i, j, k = np.nonzero(pad[1:, :, :] & ~pad[:-1, :, :])
    if len(i):
        q = np.stack([
            encode(i + 1, j, k),
            encode(i + 1, j, k + 1),
            encode(i + 1, j + 1, k + 1),
            encode(i + 1, j + 1, k),
        ], axis=1)
        quads_list.append(q)

    # +Y faces
    i, j, k = np.nonzero(pad[:, :-1, :] & ~pad[:, 1:, :])
    if len(i):
        q = np.stack([
            encode(i, j + 1, k),
            encode(i, j + 1, k + 1),
            encode(i + 1, j + 1, k + 1),
            encode(i + 1, j + 1, k),
        ], axis=1)
        quads_list.append(q)

    # -Y faces
    i, j, k = np.nonzero(pad[:, 1:, :] & ~pad[:, :-1, :])
    if len(i):
        q = np.stack([
            encode(i, j + 1, k),
            encode(i + 1, j + 1, k),
            encode(i + 1, j + 1, k + 1),
            encode(i, j + 1, k + 1),
        ], axis=1)
        quads_list.append(q)

    # +Z faces
    i, j, k = np.nonzero(pad[:, :, :-1] & ~pad[:, :, 1:])
    if len(i):
        q = np.stack([
            encode(i, j, k + 1),
            encode(i + 1, j, k + 1),
            encode(i + 1, j + 1, k + 1),
            encode(i, j + 1, k + 1),
        ], axis=1)
        quads_list.append(q)

    # -Z faces
    i, j, k = np.nonzero(pad[:, :, 1:] & ~pad[:, :, :-1])
    if len(i):
        q = np.stack([
            encode(i, j, k + 1),
            encode(i, j + 1, k + 1),
            encode(i + 1, j + 1, k + 1),
            encode(i + 1, j, k + 1),
        ], axis=1)
        quads_list.append(q)

    quads_encoded = np.vstack(quads_list)
    unique_codes, inv = np.unique(quads_encoded.ravel(), return_inverse=True)
    quads = inv.reshape(-1, 4).astype(np.int32)

    vx = unique_codes // sx
    rem = unique_codes % sx
    vy = rem // sy
    vz = rem % sy

    verts_mni = np.stack([
        (vx.astype(np.float32) - 1.5) * step_mm + origin_mni[0],
        (vy.astype(np.float32) - 1.5) * step_mm + origin_mni[1],
        (vz.astype(np.float32) - 1.5) * step_mm + origin_mni[2],
    ], axis=1)

    faces = np.vstack([
        quads[:, [0, 1, 2]],
        quads[:, [0, 2, 3]],
    ]).astype(np.int32)

    verts_three = mni_to_threejs(verts_mni)
    verts_three = taubin_smooth(verts_three, faces, iterations=smooth_iters)
    faces = ensure_outward_winding(verts_three, faces)
    normals = compute_vertex_normals(verts_three, faces)
    return verts_three, faces, normals


def parse_gifti_surface(gii_gz_bytes: bytes) -> Tuple[np.ndarray, np.ndarray]:
    """Parse FreeSurfer fsaverage5 GIfTI (.gii.gz) with zlib GZipBase64Binary DataArrays."""
    xml_bytes = gzip.decompress(gii_gz_bytes)
    root = ET.fromstring(xml_bytes)
    pts = None
    tris = None
    for da in root.findall(".//DataArray"):
        intent = da.attrib.get("Intent", "")
        data_el = da.find("Data")
        if data_el is None or not data_el.text:
            continue
        raw = zlib.decompress(base64.b64decode(data_el.text))
        if intent == "NIFTI_INTENT_POINTSET":
            pts = np.frombuffer(raw, dtype="<f4").reshape(-1, 3).copy()
        elif intent == "NIFTI_INTENT_TRIANGLE":
            tris = np.frombuffer(raw, dtype="<i4").reshape(-1, 3).copy()
    if pts is None or tris is None:
        raise RuntimeError("Invalid GIfTI surface file: missing POINTSET or TRIANGLE DataArray")
    return pts, tris


def parse_bic_obj_vertices(obj_gz_bytes: bytes) -> np.ndarray:
    """Parse vertex coordinates from BIC MNI .obj.gz surface."""
    txt = gzip.decompress(obj_gz_bytes).decode("utf-8", errors="replace")
    toks = txt.split()
    if not toks or toks[0] != "P":
        raise RuntimeError("Unexpected BIC MNI .obj header")
    n_verts = int(toks[6])
    verts = np.array(toks[7 : 7 + 3 * n_verts], dtype=np.float32).reshape(n_verts, 3)
    return verts


def compact_submesh(verts: np.ndarray, normals: np.ndarray, faces: np.ndarray) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Reindex a triangle subset to only its referenced vertices."""
    unique_idx, inv = np.unique(faces.ravel(), return_inverse=True)
    sub_verts = verts[unique_idx].copy()
    sub_normals = normals[unique_idx].copy()
    sub_faces = inv.reshape(-1, 3).astype(np.int32)
    return sub_verts, sub_faces, sub_normals


def merge_meshes(parts: List[Tuple[np.ndarray, np.ndarray]]) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Merge multiple (verts, faces) tuples into a single mesh with recomputed normals."""
    all_verts = []
    all_faces = []
    offset = 0
    for v, f in parts:
        all_verts.append(v.astype(np.float32))
        all_faces.append(f.astype(np.int32) + offset)
        offset += len(v)
    verts = np.vstack(all_verts)
    faces = np.vstack(all_faces)
    normals = compute_vertex_normals(verts, faces)
    return verts, faces, normals


def build_curved_tube_mesh(
    centerline_mni: np.ndarray,
    radii_mni: np.ndarray,
    n_ring: int = 18,
) -> Tuple[np.ndarray, np.ndarray]:
    """Build a closed, smooth anatomical horn/tube mesh in MNI space, then transform & fix winding."""
    n_pts = len(centerline_mni)
    tangents = np.zeros_like(centerline_mni)
    tangents[0] = centerline_mni[1] - centerline_mni[0]
    tangents[-1] = centerline_mni[-1] - centerline_mni[-2]
    tangents[1:-1] = centerline_mni[2:] - centerline_mni[:-2]
    tangents /= np.linalg.norm(tangents, axis=1, keepdims=True) + 1e-8

    # Parallel transport frame
    ref = np.array([0.0, 0.0, 1.0], dtype=np.float32)
    if abs(np.dot(tangents[0], ref)) > 0.9:
        ref = np.array([1.0, 0.0, 0.0], dtype=np.float32)
    n_vec = np.cross(tangents[0], ref)
    n_vec /= np.linalg.norm(n_vec) + 1e-8
    b_vec = np.cross(tangents[0], n_vec)

    angles = np.linspace(0.0, 2.0 * np.pi, n_ring, endpoint=False, dtype=np.float32)
    cos_a = np.cos(angles)[:, None]
    sin_a = np.sin(angles)[:, None]

    rings = []
    for idx in range(n_pts):
        t = tangents[idx]
        if idx > 0:
            n_vec = n_vec - np.dot(n_vec, t) * t
            n_vec /= np.linalg.norm(n_vec) + 1e-8
            b_vec = np.cross(t, n_vec)
        r = radii_mni[idx]
        ring = centerline_mni[idx][None, :] + r * (cos_a * n_vec[None, :] + sin_a * b_vec[None, :])
        rings.append(ring)

    # End caps (rounded)
    start_cap = (centerline_mni[0] - tangents[0] * radii_mni[0] * 0.6)[None, :]
    end_cap = (centerline_mni[-1] + tangents[-1] * radii_mni[-1] * 0.6)[None, :]

    verts_mni = np.vstack([start_cap] + rings + [end_cap]).astype(np.float32)
    start_cap_idx = 0
    end_cap_idx = 1 + n_pts * n_ring

    faces = []
    # Start cap fan
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        faces.append([start_cap_idx, 1 + jn, 1 + j])
    # Tube quads
    for i in range(n_pts - 1):
        b0 = 1 + i * n_ring
        b1 = 1 + (i + 1) * n_ring
        for j in range(n_ring):
            jn = (j + 1) % n_ring
            faces.append([b0 + j, b0 + jn, b1 + jn])
            faces.append([b0 + j, b1 + jn, b1 + j])
    # End cap fan
    last_base = 1 + (n_pts - 1) * n_ring
    for j in range(n_ring):
        jn = (j + 1) % n_ring
        faces.append([end_cap_idx, last_base + j, last_base + jn])

    faces_arr = np.array(faces, dtype=np.int32)
    verts_three = mni_to_threejs(verts_mni)
    faces_arr = ensure_outward_winding(verts_three, faces_arr)
    return verts_three, faces_arr


def build_ellipsoid_mesh(
    center_mni: np.ndarray,
    radii_mni: np.ndarray,
    n_lat: int = 16,
    n_lon: int = 24,
) -> Tuple[np.ndarray, np.ndarray]:
    """Build a closed UV ellipsoid in MNI space, transformed to Three.js with outward winding."""
    verts = [[0.0, 0.0, 1.0]]
    for i in range(1, n_lat):
        theta = np.pi * i / n_lat
        st, ct = np.sin(theta), np.cos(theta)
        for j in range(n_lon):
            phi = 2.0 * np.pi * j / n_lon
            verts.append([st * np.cos(phi), st * np.sin(phi), ct])
    verts.append([0.0, 0.0, -1.0])

    unit_v = np.array(verts, dtype=np.float32)
    verts_mni = center_mni[None, :] + unit_v * radii_mni[None, :]

    faces = []
    # Top cap
    for j in range(n_lon):
        jn = (j + 1) % n_lon
        faces.append([0, 1 + j, 1 + jn])
    # Middle bands
    for i in range(n_lat - 2):
        r0 = 1 + i * n_lon
        r1 = 1 + (i + 1) * n_lon
        for j in range(n_lon):
            jn = (j + 1) % n_lon
            faces.append([r0 + j, r1 + j, r1 + jn])
            faces.append([r0 + j, r1 + jn, r0 + jn])
    # Bottom cap
    bottom_idx = len(unit_v) - 1
    last_r = 1 + (n_lat - 2) * n_lon
    for j in range(n_lon):
        jn = (j + 1) % n_lon
        faces.append([bottom_idx, last_r + jn, last_r + j])

    faces_arr = np.array(faces, dtype=np.int32)
    verts_three = mni_to_threejs(verts_mni)
    faces_arr = ensure_outward_winding(verts_three, faces_arr)
    return verts_three, faces_arr


def write_glb(out_path: Path, named_meshes: List[Tuple[str, np.ndarray, np.ndarray, np.ndarray]]) -> None:
    """
    Write a valid binary glTF 2.0 (.glb) file using only Python stdlib + numpy.
    `named_meshes` is a list of (node_name, positions_f32, faces_i32, normals_f32).
    """
    bin_chunks = bytearray()
    buffer_views = []
    accessors = []
    meshes = []
    nodes = []

    def append_buffer(data: bytes, target: int) -> int:
        # 4-byte alignment
        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)
        byte_offset = len(bin_chunks)
        bin_chunks.extend(data)
        bv_idx = len(buffer_views)
        buffer_views.append({
            "buffer": 0,
            "byteOffset": byte_offset,
            "byteLength": len(data),
            "target": target,
        })
        return bv_idx

    for node_idx, (name, verts, faces, normals) in enumerate(named_meshes):
        v_f32 = np.ascontiguousarray(verts, dtype="<f4")
        n_f32 = np.ascontiguousarray(normals, dtype="<f4")

        # Normalize normals defensively
        n_len = np.linalg.norm(n_f32, axis=1, keepdims=True)
        n_f32 = n_f32 / np.where(n_len < 1e-8, 1.0, n_len)

        pos_bv = append_buffer(v_f32.tobytes(), 34962)  # ARRAY_BUFFER
        norm_bv = append_buffer(n_f32.tobytes(), 34962)

        pos_acc = len(accessors)
        accessors.append({
            "bufferView": pos_bv,
            "componentType": 5126,  # FLOAT
            "count": int(len(v_f32)),
            "type": "VEC3",
            "min": [float(x) for x in v_f32.min(axis=0)],
            "max": [float(x) for x in v_f32.max(axis=0)],
        })

        norm_acc = len(accessors)
        accessors.append({
            "bufferView": norm_bv,
            "componentType": 5126,  # FLOAT
            "count": int(len(n_f32)),
            "type": "VEC3",
        })

        flat_indices = faces.ravel()
        if len(v_f32) < 65535:
            idx_arr = np.ascontiguousarray(flat_indices, dtype="<u2")
            idx_comp_type = 5123  # UNSIGNED_SHORT
        else:
            idx_arr = np.ascontiguousarray(flat_indices, dtype="<u4")
            idx_comp_type = 5125  # UNSIGNED_INT

        idx_bv = append_buffer(idx_arr.tobytes(), 34963)  # ELEMENT_ARRAY_BUFFER
        idx_acc = len(accessors)
        accessors.append({
            "bufferView": idx_bv,
            "componentType": idx_comp_type,
            "count": int(len(idx_arr)),
            "type": "SCALAR",
        })

        meshes.append({
            "name": name,
            "primitives": [{
                "attributes": {
                    "POSITION": pos_acc,
                    "NORMAL": norm_acc,
                },
                "indices": idx_acc,
                "mode": 4,  # TRIANGLES
                "material": 0,
            }],
        })
        nodes.append({
            "name": name,
            "mesh": node_idx,
        })

    # Pad BIN buffer to 4-byte boundary
    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf_json = {
        "asset": {
            "version": "2.0",
            "generator": "NeuroPulse3D Pure-Python Atlas Exporter",
        },
        "scene": 0,
        "scenes": [{"name": "AtlasScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": [{
            "name": "NeuroDefault",
            "pbrMetallicRoughness": {
                "baseColorFactor": [1.0, 1.0, 1.0, 1.0],
                "metallicFactor": 0.1,
                "roughnessFactor": 0.55,
            },
        }],
        "buffers": [{"byteLength": len(bin_chunks)}],
        "bufferViews": buffer_views,
        "accessors": accessors,
    }

    json_bytes = json.dumps(gltf_json, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with open(out_path, "wb") as f:
        # GLB Header
        f.write(struct.pack("<III", 0x46546C67, 2, total_length))
        # JSON Chunk
        f.write(struct.pack("<II", len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        # BIN Chunk
        f.write(struct.pack("<II", len(bin_chunks), 0x004E4942))
        f.write(bin_chunks)


def build_cortical_atlas(nilearn_whl: Path, bb_tgz: Path, out_path: Path) -> None:
    print("[1/2] Building cortical atlas (fsaverage5 + BrainBrowser AAL-78)...")
    with zipfile.ZipFile(nilearn_whl) as z:
        pial_l_mni, tris_l = parse_gifti_surface(z.read("nilearn/datasets/data/fsaverage5/pial_left.gii.gz"))
        pial_r_mni, tris_r = parse_gifti_surface(z.read("nilearn/datasets/data/fsaverage5/pial_right.gii.gz"))

    with tarfile.open(bb_tgz, "r:gz") as t:
        bb_verts_mni = parse_bic_obj_vertices(t.extractfile("package/examples/models/brain-surface.obj.gz").read())
        av_raw = gzip.decompress(t.extractfile("package/examples/models/atlas-values.txt.gz").read()).decode("utf-8")
        bb_aal = np.array([int(float(x)) for x in av_raw.split()], dtype=np.int32)

    # Hemisphere-separated cKDTree AAL matching (odd=left, even=right)
    odd_mask = (bb_aal > 0) & (bb_aal % 2 == 1)
    even_mask = (bb_aal > 0) & (bb_aal % 2 == 0)

    tree_left = cKDTree(bb_verts_mni[odd_mask])
    aal_left_pool = bb_aal[odd_mask]
    _, idx_l = tree_left.query(pial_l_mni, k=1)
    vert_aal_l = aal_left_pool[idx_l]

    tree_right = cKDTree(bb_verts_mni[even_mask])
    aal_right_pool = bb_aal[even_mask]
    _, idx_r = tree_right.query(pial_r_mni, k=1)
    vert_aal_r = aal_right_pool[idx_r]

    # Map AAL ID -> region_name
    aal_to_region: Dict[int, str] = {}
    for region_name, ids in CORTICAL_REGION_AAL.items():
        for aid in ids:
            aal_to_region[aid] = region_name

    def assign_triangles(pts_mni: np.ndarray, tris: np.ndarray, vert_aal: np.ndarray, tree: cKDTree, pool: np.ndarray) -> Dict[str, np.ndarray]:
        tri_regions: Dict[str, List[int]] = {name: [] for name in CORTICAL_REGION_AAL}
        v_regs = [aal_to_region.get(int(a)) for a in vert_aal]

        # Collect ties for centroid lookup
        tie_indices = []
        for ti, (a, b, c) in enumerate(tris):
            ra, rb, rc = v_regs[a], v_regs[b], v_regs[c]
            if ra is not None and (ra == rb or ra == rc):
                tri_regions[ra].append(ti)
            elif rb is not None and rb == rc:
                tri_regions[rb].append(ti)
            else:
                tie_indices.append(ti)

        if tie_indices:
            centroids = pts_mni[tris[tie_indices]].mean(axis=1)
            _, c_idx = tree.query(centroids, k=1)
            c_aals = pool[c_idx]
            for ti, aid in zip(tie_indices, c_aals):
                r = aal_to_region.get(int(aid))
                if r is not None:
                    tri_regions[r].append(ti)
                else:
                    # Fallback to first valid vertex region if any
                    a, b, c = tris[ti]
                    for v_id in (a, b, c):
                        vr = v_regs[v_id]
                        if vr is not None:
                            tri_regions[vr].append(ti)
                            break

        return {k: np.array(v, dtype=np.int32) for k, v in tri_regions.items() if len(v) > 0}

    tri_map_l = assign_triangles(pial_l_mni, tris_l, vert_aal_l, tree_left, aal_left_pool)
    tri_map_r = assign_triangles(pial_r_mni, tris_r, vert_aal_r, tree_right, aal_right_pool)

    # Transform to Three.js & fix det = -1 winding + recompute outward normals
    verts_l = mni_to_threejs(pial_l_mni)
    faces_l = ensure_outward_winding(verts_l, tris_l)
    normals_l = compute_vertex_normals(verts_l, faces_l)

    verts_r = mni_to_threejs(pial_r_mni)
    faces_r = ensure_outward_winding(verts_r, tris_r)
    normals_r = compute_vertex_normals(verts_r, faces_r)

    # Inset vertices along outward normals to prevent Z-fighting with shells
    verts_l_inset = verts_l - CORTICAL_INSET * normals_l
    verts_r_inset = verts_r - CORTICAL_INSET * normals_r

    named_meshes: List[Tuple[str, np.ndarray, np.ndarray, np.ndarray]] = [
        ("cortex_shell_left", verts_l, faces_l, normals_l),
        ("cortex_shell_right", verts_r, faces_r, normals_r),
    ]

    for region_name in CORTICAL_REGION_AAL:
        parts: List[Tuple[np.ndarray, np.ndarray]] = []
        if region_name in tri_map_l:
            sv, sf, _ = compact_submesh(verts_l_inset, normals_l, faces_l[tri_map_l[region_name]])
            parts.append((sv, sf))
        if region_name in tri_map_r:
            sv, sf, _ = compact_submesh(verts_r_inset, normals_r, faces_r[tri_map_r[region_name]])
            parts.append((sv, sf))
        if not parts:
            raise RuntimeError(f"Cortical region {region_name} produced zero triangles!")
        mv, mf, mn = merge_meshes(parts)
        named_meshes.append((region_name, mv, mf, mn))
        print(f"  - {region_name:30s}: {len(mv):5d} verts, {len(mf):5d} tris")

    write_glb(out_path, named_meshes)
    print(f"  -> Wrote {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")


def build_subcortical_atlas(nilearn_whl: Path, bb_tgz: Path, out_path: Path) -> None:
    print("[2/2] Building subcortical atlas (DBS + MNI ICBM152 + calibrated limbic nuclei)...")
    named_meshes: List[Tuple[str, np.ndarray, np.ndarray, np.ndarray]] = []

    # 1 & 2. BrainBrowser dbs.json.gz (Thalamus + Basal Ganglia)
    with tarfile.open(bb_tgz, "r:gz") as t:
        dbs = json.loads(gzip.decompress(t.extractfile("package/examples/models/dbs.json.gz").read()).decode("utf-8"))
    dbs_verts_mni = np.array(dbs["vertices"], dtype=np.float32).reshape(-1, 3)
    dbs_verts_three = mni_to_threejs(dbs_verts_mni)

    def build_dbs_group(shape_indices: List[int]) -> Tuple[np.ndarray, np.ndarray, np.ndarray]:
        parts: List[Tuple[np.ndarray, np.ndarray]] = []
        for si in shape_indices:
            raw_faces = np.array(dbs["shapes"][si]["indices"], dtype=np.int32).reshape(-1, 3)
            # Compact per shape & verify positive signed volume individually!
            u_idx, inv = np.unique(raw_faces.ravel(), return_inverse=True)
            sv = dbs_verts_three[u_idx].copy()
            sf = inv.reshape(-1, 3).astype(np.int32)
            sf = ensure_outward_winding(sv, sf)
            parts.append((sv, sf))
        return merge_meshes(parts)

    thal_v, thal_f, thal_n = build_dbs_group([48, 85])
    named_meshes.append(("region_thalamus", thal_v, thal_f, thal_n))

    bg_v, bg_f, bg_n = build_dbs_group([0, 1, 23, 24, 61, 62])
    named_meshes.append(("region_basal_ganglia", bg_v, bg_f, bg_n))

    # 3, 4, 5. MNI ICBM152 GM/WM volumes (Cerebellum, Brainstem, Corpus Callosum)
    with zipfile.ZipFile(nilearn_whl) as z:
        gm_raw = gzip.decompress(z.read("nilearn/datasets/data/mni_icbm152_gm_tal_nlin_sym_09a_converted.nii.gz"))
        wm_raw = gzip.decompress(z.read("nilearn/datasets/data/mni_icbm152_wm_tal_nlin_sym_09a_converted.nii.gz"))

    gm_vol = np.frombuffer(gm_raw[352:], dtype=np.uint8).reshape((197, 233, 189), order="F")
    wm_vol = np.frombuffer(wm_raw[352:], dtype=np.uint8).reshape((197, 233, 189), order="F")

    # MNI-152 affine for ICBM152 2009a: srow offsets (-98, -134, -72)
    ii, jj, kk = np.ogrid[0:197, 0:233, 0:189]
    x_mni = ii - 98.0
    y_mni = jj - 134.0
    z_mni = kk - 72.0

    # Cerebellum: downsample 2x for crisp ~15k tris, smooth GM > 135
    gm_smooth = ndimage.gaussian_filter(gm_vol.astype(np.float32), sigma=1.1)
    cb_mask = (gm_smooth > 135.0) & (y_mni < -28.0) & (z_mni < -10.0) & (z_mni > -62.0) & (np.abs(x_mni) < 60.0)
    cb_mask_ds = cb_mask[::2, ::2, ::2]
    cb_v, cb_f, cb_n = extract_surface_from_mask(
        cb_mask_ds,
        origin_mni=np.array([-98.0, -134.0, -72.0], dtype=np.float32),
        step_mm=2.0,
        smooth_iters=14,
    )
    named_meshes.append(("region_cerebellum", cb_v, cb_f, cb_n))

    # Brainstem: 1mm smoothed WM > 118, |x| < 18, -42 < y < -6, z < -8
    wm_smooth = ndimage.gaussian_filter(wm_vol.astype(np.float32), sigma=0.8)
    bs_mask = (wm_smooth > 118.0) & (np.abs(x_mni) < 18.0) & (y_mni > -42.0) & (y_mni < -6.0) & (z_mni < -8.0)
    bs_v, bs_f, bs_n = extract_surface_from_mask(
        bs_mask,
        origin_mni=np.array([-98.0, -134.0, -72.0], dtype=np.float32),
        step_mm=1.0,
        smooth_iters=12,
    )
    named_meshes.append(("region_brainstem", bs_v, bs_f, bs_n))

    # Corpus Callosum: 1mm smoothed WM > 215, |x| < 16, -42 < y < 32, 2 < z < 32
    cc_mask = (wm_smooth > 215.0) & (np.abs(x_mni) < 16.0) & (y_mni > -42.0) & (y_mni < 32.0) & (z_mni > 2.0) & (z_mni < 32.0)
    cc_v, cc_f, cc_n = extract_surface_from_mask(
        cc_mask,
        origin_mni=np.array([-98.0, -134.0, -72.0], dtype=np.float32),
        step_mm=1.0,
        smooth_iters=12,
    )
    named_meshes.append(("region_corpus_callosum", cc_v, cc_f, cc_n))

    # 6. Hippocampus: bilateral curved hippocampal horns calibrated to MNI X=+-26, Y=[-36,-8], Z=[-18,-2]
    t = np.linspace(0.0, 1.0, 22, dtype=np.float32)
    hipp_parts: List[Tuple[np.ndarray, np.ndarray]] = []
    for sign in (-1.0, 1.0):
        # Posterior tail (-36, -2) arching anteriorly & inferiorly to head (-8, -18) with lateral C-sweep
        hx = sign * (24.0 + 4.5 * np.sin(np.pi * (t ** 0.85)))
        hy = -36.0 + 28.0 * t
        hz = -2.0 - 16.0 * (t ** 0.9) + 3.2 * np.sin(np.pi * t)
        radii = 3.2 + 2.4 * (t ** 1.1) + 0.8 * np.sin(np.pi * t)
        centerline = np.stack([hx, hy, hz], axis=1)
        hv, hf = build_curved_tube_mesh(centerline, radii, n_ring=18)
        hipp_parts.append((hv, hf))
    hipp_v, hipp_f, hipp_n = merge_meshes(hipp_parts)
    named_meshes.append(("region_hippocampus", hipp_v, hipp_f, hipp_n))

    # 7. Amygdala: bilateral amygdaloid nuclei calibrated to MNI X=+-22, Y=[-8,2], Z=[-22,-12]
    amyg_parts: List[Tuple[np.ndarray, np.ndarray]] = []
    for sign in (-1.0, 1.0):
        av, af = build_ellipsoid_mesh(
            center_mni=np.array([sign * 22.0, -3.0, -17.0], dtype=np.float32),
            radii_mni=np.array([5.5, 5.2, 5.0], dtype=np.float32),
            n_lat=16,
            n_lon=24,
        )
        amyg_parts.append((av, af))
    amyg_v, amyg_f, amyg_n = merge_meshes(amyg_parts)
    named_meshes.append(("region_amygdala", amyg_v, amyg_f, amyg_n))

    # 8. Nucleus Accumbens: bilateral ventral striatal nuclei calibrated to MNI X=+-10, Y=[6,16], Z=[-10,-2]
    nacc_parts: List[Tuple[np.ndarray, np.ndarray]] = []
    for sign in (-1.0, 1.0):
        nv, nf = build_ellipsoid_mesh(
            center_mni=np.array([sign * 10.0, 11.0, -6.0], dtype=np.float32),
            radii_mni=np.array([4.5, 5.2, 4.0], dtype=np.float32),
            n_lat=16,
            n_lon=24,
        )
        nacc_parts.append((nv, nf))
    nacc_v, nacc_f, nacc_n = merge_meshes(nacc_parts)
    named_meshes.append(("region_nucleus_accumbens", nacc_v, nacc_f, nacc_n))

    for name, mv, mf, _ in named_meshes:
        print(f"  - {name:30s}: {len(mv):5d} verts, {len(mf):5d} tris")

    write_glb(out_path, named_meshes)
    print(f"  -> Wrote {out_path} ({out_path.stat().st_size / 1024:.1f} KB)")


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    models_dir = repo_root / "public" / "models"
    models_dir.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="neuropulse_atlas_") as tmpdir:
        tmp = Path(tmpdir)
        print(f"Downloading source neuroimaging packages into {tmp} ...")
        subprocess.run(
            [sys.executable, "-m", "pip", "download", "--no-deps", "-q", "nilearn==0.14.1", "-d", str(tmp)],
            check=True,
        )
        subprocess.run(
            ["npm", "pack", "--quiet", "brainbrowser@2.3.0", "--pack-destination", str(tmp)],
            check=True,
            shell=(sys.platform == "win32"),
        )

        whl_matches = list(tmp.glob("nilearn-*.whl"))
        tgz_matches = list(tmp.glob("brainbrowser-*.tgz"))
        if not whl_matches or not tgz_matches:
            raise RuntimeError("Failed to download nilearn wheel or brainbrowser tarball.")

        nilearn_whl = whl_matches[0]
        bb_tgz = tgz_matches[0]

        build_cortical_atlas(nilearn_whl, bb_tgz, models_dir / "brain_cortex.glb")
        build_subcortical_atlas(nilearn_whl, bb_tgz, models_dir / "brain_subcortical.glb")

    print("Temporary downloads cleaned up. Atlas generation complete.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
