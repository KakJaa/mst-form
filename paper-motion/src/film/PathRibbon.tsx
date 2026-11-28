import React, {useMemo} from 'react';
import * as THREE from 'three';

// A flat web/belt following a 2D path in the XY plane, extruded across Z. Its texture scrolls
// along the path at the surface speed V, so it moves in sync with rolls of omega = V / r.
export type P2 = [number, number];

export const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, n = 24): P2[] =>
  Array.from({length: n + 1}, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });

export const linePts = (a: P2, b: P2, step = 0.1): P2[] => {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
  return Array.from({length: n + 1}, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
};

export const buildRibbon = (pts: P2[], halfZ: number, thickness = 0, uvScale = 2) => {
  const n = pts.length;
  const lengths = [0];
  for (let i = 1; i < n; i++) lengths.push(lengths[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const layers = thickness > 0 ? [thickness / 2, -thickness / 2] : [0];
  layers.forEach((off, L) => {
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(n - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l;
      const ny = (b[0] - a[0]) / l;
      for (const z of [-halfZ, halfZ]) {
        pos.push(pts[i][0] + nx * off, pts[i][1] + ny * off, z);
        uv.push(lengths[i] / uvScale, z > 0 ? 1 : 0);
      }
      if (i < n - 1) {
        const k = L * n * 2 + i * 2;
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return {geo: g, length: lengths[n - 1]};
};

export const PathRibbon: React.FC<{pts: P2[]; halfZ: number; t: number; speed: number; tex: THREE.Texture; uvScale?: number; thickness?: number; color?: string; roughness?: number; metalness?: number; z?: number}> = ({pts, halfZ, t, speed, tex, uvScale = 2, thickness = 0, color = '#ffffff', roughness = 0.7, metalness = 0, z = 0}) => {
  const {geo, map} = useMemo(() => {
    const m = tex.clone();
    m.needsUpdate = true;
    return {geo: buildRibbon(pts, halfZ, thickness, uvScale).geo, map: m};
  }, [pts, halfZ, thickness, uvScale, tex]);
  map.offset.x = -(speed * t) / uvScale;
  return (
    <mesh geometry={geo} position={[0, 0, z]} castShadow receiveShadow>
      <meshStandardMaterial map={map} color={color} roughness={roughness} metalness={metalness} side={THREE.DoubleSide} />
    </mesh>
  );
};
