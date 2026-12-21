import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type Vec3 = [number, number, number];

const STAGES = [
  { id: '01', label: '01 · Flat Sheet', target: 0 },
  { id: '02', label: '02 · Square Base', target: 0.28 },
  { id: '03', label: '03 · Bird Base', target: 0.58 },
  { id: '04', label: '04 · Reverse Fold', target: 0.82 },
  { id: '05', label: '05 · Crane', target: 1 },
] as const;

const MILESTONES = [0.28, 0.58, 0.82];

function getStageIndex(t: number): number {
  if (t < 0.18) return 0;
  if (t < 0.44) return 1;
  if (t < 0.7) return 2;
  if (t < 0.91) return 3;
  return 4;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

function rangeT(t: number, start: number, end: number): number {
  return smoothstep((t - start) / (end - start));
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

function lerpVec3(a: Vec3, b: Vec3, k: number): Vec3 {
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function rotatePointAroundAxis(p: Vec3, origin: Vec3, axis: Vec3, angle: number): Vec3 {
  const px = p[0] - origin[0];
  const py = p[1] - origin[1];
  const pz = p[2] - origin[2];
  const len = Math.hypot(axis[0], axis[1], axis[2]) || 1;
  const ux = axis[0] / len;
  const uy = axis[1] / len;
  const uz = axis[2] / len;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dot = ux * px + uy * py + uz * pz;
  const cx = uy * pz - uz * py;
  const cy = uz * px - ux * pz;
  const cz = ux * py - uy * px;
  return [
    origin[0] + px * cos + cx * sin + ux * dot * (1 - cos),
    origin[1] + py * cos + cy * sin + uy * dot * (1 - cos),
    origin[2] + pz * cos + cz * sin + uz * dot * (1 - cos),
  ];
}

// ============================================================================
// Geometry constants for a unit-side (side = 1) Square Base diamond
// Derived from a flat square of side sqrt(2) (half-diagonal = 1? No: side = 2 -> half-side = 1):
// In our square [-1, 1] x [-1, 1] (side = 2, diagonal = 2*sqrt(2)):
//   Half-diagonal = sqrt(2) ≈ 1.41421
//   Half-side = 1.0
// Wait: in the Square Base folded from a square of side 2:
//   Top (O) to Bottom (corners T,B,L,R) = half-diagonal = sqrt(2) ≈ 1.41421
//   Top (O) to Left/Right (edge midpoints M_L, M_R) = half-side = 1.0
//   So the Square Base is a 1x1 diamond:
//     Top O     = (0, +S, 0)     where S = sqrt(2)/2 ≈ 0.70711
//     Bottom B  = (0, -S, 0)     distance O-B = sqrt(2) (exact!)
//     Left M_L  = (-S, 0, 0)     distance O-M_L = 1.0 (exact!)
//     Right M_R = (+S, 0, 0)     distance O-M_R = 1.0 (exact!)
// ============================================================================
const S = Math.SQRT1_2; // 0.70710678
const K_X = Math.SQRT2 - 1; // 0.41421356 (exact tan(22.5 deg))
const K_Y = 1 - S; // 0.29289322 (exact horizontal petal-fold crease height!)
const PETAL_TOP_Y = 2 - S; // 1.29289322 (exact top tip of Bird Base!)

// Phase A (t = 0.00 -> 0.28): 9-vertex flat square -> diagonal half-fold -> Square Base
// Vertices in diamond orientation (rotated 45 deg from upright square):
// 0: O (center)
// 1: T (top corner, square [1, 1])
// 2: R (right corner, square [1, -1])
// 3: B (bottom corner, square [-1, -1])
// 4: L (left corner, square [-1, 1])
// 5: M_TR (square [1, 0])
// 6: M_BR (square [0, -1])
// 7: M_BL (square [-1, 0])
// 8: M_TL (square [0, 1])
const SQ_UVS: [number, number][] = [
  [0.5, 0.5],
  [1, 1],
  [1, 0],
  [0, 0],
  [0, 1],
  [1, 0.5],
  [0.5, 0],
  [0, 0.5],
  [0.5, 1],
];

const PHASE_A_TRIS: [number, number, number][] = [
  // Top half (4 triangles)
  [0, 1, 8], // O, T, M_TL
  [0, 8, 4], // O, M_TL, L
  [0, 5, 1], // O, M_TR, T
  [0, 2, 5], // O, R, M_TR
  // Bottom half (4 triangles)
  [0, 4, 7], // O, L, M_BL
  [0, 7, 3], // O, M_BL, B
  [0, 3, 6], // O, B, M_BR
  [0, 6, 2], // O, M_BR, R
];

const PHASE_A_EDGES: [number, number][] = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [0, 5], [0, 6], [0, 7], [0, 8],
  [1, 5], [5, 2], [2, 6], [6, 3],
  [3, 7], [7, 4], [4, 8], [8, 1],
];

// Flat diamond positions (distance O-corner = sqrt(2), O-mid = 1)
const FLAT_DIAMOND: Vec3[] = [
  [0, 0, 0],
  [0, Math.SQRT2, 0],
  [Math.SQRT2, 0, 0],
  [0, -Math.SQRT2, 0],
  [-Math.SQRT2, 0, 0],
  [S, S, 0],
  [S, -S, 0],
  [-S, -S, 0],
  [-S, S, 0],
];

// Compute exact Phase A vertices for t in [0, 0.28]
function computePhaseAVertices(t: number): Vec3[] {
  // Sub-step 1 (t = 0.04 -> 0.14): Rigid 180-deg diagonal half-fold!
  // Top half (T, M_TL, M_TR) folds forward (+Z) and down around the horizontal diagonal L-R (y = 0)
  const foldHalf = rangeT(t, 0.04, 0.14);
  const halfAngle = foldHalf * Math.PI; // 0 -> PI

  const afterHalf: Vec3[] = FLAT_DIAMOND.map((p, idx) => {
    if (idx === 1 || idx === 5 || idx === 8) {
      // Rotate around X axis (+X) so +Y swings toward +Z then down to -Y
      const rot = rotatePointAroundAxis(p, [0, 0, 0], [1, 0, 0], halfAngle);
      return [rot[0], rot[1], rot[2] + (foldHalf > 0.01 ? 0.008 * foldHalf : 0)];
    }
    return [...p] as Vec3;
  });

  if (t <= 0.14) return afterHalf;

  // Sub-step 2 (t = 0.14 -> 0.28): Preliminary / Square Base collapse!
  // Center O rises from (0, 0) to (0, +S).
  // Front-half (T, M_TL, M_TR) and Back-half (B, M_BL, M_BR) form the crisp 1x1 diamond
  // while L and R swing smoothly inward & down to meet T and B at the bottom point (0, -S).
  const k = rangeT(t, 0.14, 0.28);
  // Arc lift in Z during collapse so side flaps visibly tuck inside instead of passing straight through
  const arc = Math.sin(k * Math.PI);

  const sqBase: Vec3[] = [
    [0, S, 0], // 0: O (top of diamond)
    [0, -S, 0.014], // 1: T (bottom front point)
    [0, -S, 0.004], // 2: R (tucked inside right -> bottom)
    [0, -S, -0.014], // 3: B (bottom back point)
    [0, -S, -0.004], // 4: L (tucked inside left -> bottom)
    [S, 0, 0.01], // 5: M_TR (right front corner)
    [S, 0, -0.01], // 6: M_BR (right back corner)
    [-S, 0, -0.01], // 7: M_BL (left back corner)
    [-S, 0, 0.01], // 8: M_TL (left front corner)
  ];

  const out: Vec3[] = new Array(9);
  for (let i = 0; i < 9; i++) {
    const p = lerpVec3(afterHalf[i], sqBase[i], k);
    // Keep L and R swinging cleanly in an arc as they tuck down to the bottom point
    if (i === 2) {
      p[1] -= arc * 0.36;
      p[2] += arc * 0.08;
    } else if (i === 4) {
      p[1] -= arc * 0.36;
      p[2] -= arc * 0.08;
    } else if (i === 1) {
      p[2] += arc * 0.16;
    } else if (i === 3) {
      p[2] -= arc * 0.16;
    }
    out[i] = p;
  }
  return out;
}

// Helper: build a flat-shaded Persimmon origami mesh + crisp crease outline from 2D/3D triangle coords
function buildOrigamiPiece(
  tris: [Vec3, Vec3, Vec3][],
  edges: [Vec3, Vec3][],
  paperMat: THREE.Material,
  edgeMat: THREE.LineBasicMaterial
): THREE.Group {
  const g = new THREE.Group();
  const pos = new Float32Array(tris.length * 9);
  const uvs = new Float32Array(tris.length * 6);
  for (let i = 0; i < tris.length; i++) {
    for (let j = 0; j < 3; j++) {
      const p = tris[i][j];
      const pi = (i * 3 + j) * 3;
      pos[pi] = p[0];
      pos[pi + 1] = p[1];
      pos[pi + 2] = p[2];
      const ui = (i * 3 + j) * 2;
      uvs[ui] = (p[0] + 1) * 0.5;
      uvs[ui + 1] = (p[1] + 1) * 0.5;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  g.add(new THREE.Mesh(geo, paperMat));

  if (edges.length > 0) {
    const epos = new Float32Array(edges.length * 6);
    for (let i = 0; i < edges.length; i++) {
      epos[i * 6] = edges[i][0][0];
      epos[i * 6 + 1] = edges[i][0][1];
      epos[i * 6 + 2] = edges[i][0][2];
      epos[i * 6 + 3] = edges[i][1][0];
      epos[i * 6 + 4] = edges[i][1][1];
      epos[i * 6 + 5] = edges[i][1][2];
    }
    const egeo = new THREE.BufferGeometry();
    egeo.setAttribute('position', new THREE.BufferAttribute(epos, 3));
    g.add(new THREE.LineSegments(egeo, edgeMat));
  }
  return g;
}

// ============================================================================
// High-DPI Notion Data Table Texture (Front Face, 1024x1024)
// ============================================================================
function createNotionTableTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const pad = 44;
  const innerW = size - pad * 2;

  ctx.strokeStyle = '#D5CEC2';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, size - 6, size - 6);

  // Top database bar
  ctx.fillStyle = '#F9F7F3';
  ctx.fillRect(4, 4, size - 8, 108);
  ctx.strokeStyle = '#E6E1D8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 112);
  ctx.lineTo(size - 4, 112);
  ctx.stroke();

  // Table view icon
  ctx.fillStyle = '#66615B';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(pad, 45 + i * 10, 26, 3.5);
  }

  ctx.fillStyle = '#1C1B19';
  ctx.font = '600 30px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Operations Hub · Table View', pad + 40, 58);

  // Record count pill
  ctx.fillStyle = '#EFEBE3';
  roundRect(ctx, size - pad - 134, 38, 134, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#66615B';
  ctx.font = '500 19px "IBM Plex Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('6 systems', size - pad - 67, 59);
  ctx.textAlign = 'left';

  const colWidths = [
    Math.round(innerW * 0.37),
    Math.round(innerW * 0.23),
    Math.round(innerW * 0.2),
    innerW - Math.round(innerW * 0.37) - Math.round(innerW * 0.23) - Math.round(innerW * 0.2),
  ];
  const colX = [pad];
  for (let i = 0; i < 3; i++) colX.push(colX[i] + colWidths[i]);

  const headerY = 112;
  const headerH = 72;
  ctx.fillStyle = '#FCFCFA';
  ctx.fillRect(4, headerY, size - 8, headerH);
  ctx.strokeStyle = '#E6E1D8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, headerY + headerH);
  ctx.lineTo(size - 4, headerY + headerH);
  ctx.stroke();

  const headers = ['System', 'Status', 'Area', 'Cadence'];
  ctx.fillStyle = '#66615B';
  ctx.font = '500 21px "IBM Plex Sans", -apple-system, sans-serif';
  headers.forEach((h, i) => {
    ctx.fillText(h, colX[i] + 16, headerY + headerH / 2 + 1);
  });

  const rows = [
    { system: 'Client Onboarding', status: 'Active', pillBg: '#EAF0E4', pillFg: '#4B5E3B', area: 'Delivery', cadence: 'Weekly' },
    { system: 'Quarterly OKRs', status: 'In Review', pillBg: '#E9EEF6', pillFg: '#3B4D7A', area: 'Strategy', cadence: 'Quarterly' },
    { system: 'Design System', status: 'Shipped', pillBg: '#FBF1EB', pillFg: '#A14D29', area: 'Brand', cadence: 'Ongoing' },
    { system: 'Sprint Triage', status: 'Active', pillBg: '#EAF0E4', pillFg: '#4B5E3B', area: 'Product', cadence: 'Bi-weekly' },
    { system: 'Hiring Pipeline', status: 'Planned', pillBg: '#F7F0DF', pillFg: '#8A6B26', area: 'People', cadence: 'Monthly' },
    { system: 'Knowledge Wiki', status: 'Shipped', pillBg: '#FBF1EB', pillFg: '#A14D29', area: 'Ops', cadence: 'Continuous' },
  ];

  const rowStartY = headerY + headerH;
  const rowH = 122;

  rows.forEach((row, idx) => {
    const y = rowStartY + idx * rowH;
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#FDFCF9';
    ctx.fillRect(4, y, size - 8, rowH);

    ctx.strokeStyle = '#E6E1D8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, y + rowH);
    ctx.lineTo(size - 4, y + rowH);
    ctx.stroke();

    const midY = y + rowH / 2 + 1;

    ctx.fillStyle = '#1C1B19';
    ctx.font = '600 25px "IBM Plex Sans", -apple-system, sans-serif';
    ctx.fillText(row.system, colX[0] + 16, midY);

    ctx.font = '500 20px "IBM Plex Sans", -apple-system, sans-serif';
    const textW = ctx.measureText(row.status).width;
    const pillW = textW + 32;
    const pillH = 40;
    const pillX = colX[1] + 16;
    const pillY = midY - pillH / 2 - 1;
    ctx.fillStyle = row.pillBg;
    roundRect(ctx, pillX, pillY, pillW, pillH, 20);
    ctx.fill();
    ctx.fillStyle = row.pillFg;
    ctx.fillText(row.status, pillX + 16, midY);

    ctx.fillStyle = '#47433E';
    ctx.font = '400 22px "IBM Plex Sans", -apple-system, sans-serif';
    ctx.fillText(row.area, colX[2] + 16, midY);

    ctx.fillStyle = '#66615B';
    ctx.fillText(row.cadence, colX[3] + 16, midY);
  });

  ctx.strokeStyle = '#ECE7DF';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], headerY);
    ctx.lineTo(colX[i], rowStartY + rows.length * rowH);
    ctx.stroke();
  }

  const footY = rowStartY + rows.length * rowH;
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(4, footY, size - 8, size - footY - 4);
  ctx.fillStyle = '#8C857B';
  ctx.font = '500 21px "IBM Plex Sans", -apple-system, sans-serif';
  ctx.fillText('+ New system', pad + 16, footY + (size - footY) / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// Persimmon Terracotta Washi Paper Texture (Back Face & Folded Crane)
// ============================================================================
function createPersimmonPaperTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#F0C0A0');
  grad.addColorStop(0.52, '#E29E77');
  grad.addColorStop(1, '#CC7649');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 26;
    const angle = rand() * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 236, 220, 0.16)' : 'rgba(124, 54, 27, 0.10)';
    ctx.lineWidth = 0.8 + rand() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export default function TableToCraneHero() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const stateRef = useRef({
    t: 0,
    targetT: 1,
    playing: true,
    pauseTimer: 0,
    lastMilestone: -1,
    pointerX: 0,
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
    flapTime: 0,
    reducedMotion: false,
    manualOverride: false,
  });

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const tParam = params.get('t');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stateRef.current.reducedMotion = reducedMotion;

    if (tParam !== null && !Number.isNaN(parseFloat(tParam))) {
      const clamped = clamp01(parseFloat(tParam));
      stateRef.current.t = clamped;
      stateRef.current.targetT = clamped;
      stateRef.current.playing = false;
      stateRef.current.manualOverride = true;
      setProgress(clamped);
      setIsPlaying(false);
    } else if (reducedMotion) {
      stateRef.current.t = 0;
      stateRef.current.targetT = 0;
      stateRef.current.playing = false;
      setProgress(0);
      setIsPlaying(false);
    } else {
      stateRef.current.t = 0;
      stateRef.current.targetT = 1;
      stateRef.current.playing = true;
      setProgress(0);
      setIsPlaying(true);
    }

    const scene = new THREE.Scene();
    const width = container.clientWidth || 560;
    const height = container.clientHeight || 460;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.14, 4.65);
    camera.lookAt(0, 0.05, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Warm Japandi studio lighting
    const ambient = new THREE.AmbientLight('#FFFDF9', 1.48);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#FFF6EA', 1.45);
    keyLight.position.set(2.5, 3.8, 4.2);
    scene.add(keyLight);

    const leftFill = new THREE.DirectionalLight('#FFF0E0', 1.05);
    leftFill.position.set(-3.4, 2.5, 3.5);
    scene.add(leftFill);

    const rimLight = new THREE.DirectionalLight('#F5CFAF', 0.75);
    rimLight.position.set(0.3, 2.2, -3.5);
    scene.add(rimLight);

    const tableTex = createNotionTableTexture();
    const paperTex = createPersimmonPaperTexture();

    const frontTableMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      color: new THREE.Color('#FFFFFF'),
      toneMapped: false,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.FrontSide,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const backPaperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.BackSide,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const doublePaperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.DoubleSide,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const creaseMatA = new THREE.LineBasicMaterial({
      color: '#8E4322',
      transparent: true,
      opacity: 0,
    });

    const creaseMatB = new THREE.LineBasicMaterial({
      color: '#8E4322',
      transparent: true,
      opacity: 0.34,
    });

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // ========================================================================
    // PHASE A GROUP (t = 0.00 -> 0.28): Flat Sheet -> Half Fold -> Square Base
    // ========================================================================
    const phaseAGroup = new THREE.Group();
    rootGroup.add(phaseAGroup);

    const phaseAPos = new Float32Array(PHASE_A_TRIS.length * 9);
    const phaseAUvs = new Float32Array(PHASE_A_TRIS.length * 6);
    for (let i = 0; i < PHASE_A_TRIS.length; i++) {
      for (let j = 0; j < 3; j++) {
        const vi = PHASE_A_TRIS[i][j];
        phaseAUvs[(i * 3 + j) * 2] = SQ_UVS[vi][0];
        phaseAUvs[(i * 3 + j) * 2 + 1] = SQ_UVS[vi][1];
      }
    }
    const phaseAGeo = new THREE.BufferGeometry();
    phaseAGeo.setAttribute('position', new THREE.BufferAttribute(phaseAPos, 3));
    phaseAGeo.setAttribute('uv', new THREE.BufferAttribute(phaseAUvs, 2));

    const phaseAFront = new THREE.Mesh(phaseAGeo, frontTableMat);
    const phaseABack = new THREE.Mesh(phaseAGeo, backPaperMat);
    phaseAGroup.add(phaseAFront, phaseABack);

    const phaseAEdgePos = new Float32Array(PHASE_A_EDGES.length * 6);
    const phaseAEdgeGeo = new THREE.BufferGeometry();
    phaseAEdgeGeo.setAttribute('position', new THREE.BufferAttribute(phaseAEdgePos, 3));
    const phaseALines = new THREE.LineSegments(phaseAEdgeGeo, creaseMatA);
    phaseAGroup.add(phaseALines);

    // ========================================================================
    // PHASE B GROUP (t = 0.28 -> 1.00): Authentic Hinged Orizuru Rig
    // Starts in the EXACT Square Base diamond: O=(0,+S), B=(0,-S), M_L=(-S,0), M_R=(+S,0)
    // ========================================================================
    const phaseBGroup = new THREE.Group();
    rootGroup.add(phaseBGroup);

    // 1. Central body diamond core (upper triangle between O, K_L, K_R + subtle puffing sides)
    const bodyCore = new THREE.Group();
    phaseBGroup.add(bodyCore);

    const bodyFrontUpper = buildOrigamiPiece(
      [
        [[0, S, 0.008], [-K_X, K_Y, 0.012], [0, K_Y, 0.014]],
        [[0, S, 0.008], [0, K_Y, 0.014], [K_X, K_Y, 0.012]],
      ],
      [
        [[0, S, 0.009], [-K_X, K_Y, 0.013]],
        [[0, S, 0.009], [K_X, K_Y, 0.013]],
        [[-K_X, K_Y, 0.013], [K_X, K_Y, 0.013]],
      ],
      doublePaperMat,
      creaseMatB
    );
    const bodyBackUpper = buildOrigamiPiece(
      [
        [[0, S, -0.008], [0, K_Y, -0.014], [-K_X, K_Y, -0.012]],
        [[0, S, -0.008], [K_X, K_Y, -0.012], [0, K_Y, -0.014]],
      ],
      [
        [[0, S, -0.009], [-K_X, K_Y, -0.013]],
        [[0, S, -0.009], [K_X, K_Y, -0.013]],
        [[-K_X, K_Y, -0.013], [K_X, K_Y, -0.013]],
      ],
      doublePaperMat,
      creaseMatB
    );
    // Lower body pocket (visible as the sculptural diamond chest/keel once legs lift & wings spread)
    const bodyLowerFront = buildOrigamiPiece(
      [
        [[-K_X, K_Y, 0.012], [0, -0.34, 0.02], [0, K_Y, 0.014]],
        [[0, K_Y, 0.014], [0, -0.34, 0.02], [K_X, K_Y, 0.012]],
      ],
      [
        [[-K_X, K_Y, 0.013], [0, -0.34, 0.021]],
        [[K_X, K_Y, 0.013], [0, -0.34, 0.021]],
      ],
      doublePaperMat,
      creaseMatB
    );
    const bodyLowerBack = buildOrigamiPiece(
      [
        [[-K_X, K_Y, -0.012], [0, K_Y, -0.014], [0, -0.34, -0.02]],
        [[0, K_Y, -0.014], [K_X, K_Y, -0.012], [0, -0.34, -0.02]],
      ],
      [
        [[-K_X, K_Y, -0.013], [0, -0.34, -0.021]],
        [[K_X, K_Y, -0.013], [0, -0.34, -0.021]],
      ],
      doublePaperMat,
      creaseMatB
    );
    bodyCore.add(bodyFrontUpper, bodyBackUpper, bodyLowerFront, bodyLowerBack);

    // 2. Kite Flaps (2 front, 2 back) — hinged along the exact 22.5-deg crease lines T -> K_L and T -> K_R
    // Each flap is the triangle (T=[0,-S], M_L=[-S,0], K_L=[-K_X, K_Y]) rotated around axis (K_L - T)
    function createKiteFlap(side: -1 | 1, zSign: 1 | -1) {
      const hingeOrigin = new THREE.Vector3(0, -S, zSign * 0.018);
      const axis = new THREE.Vector3(side * K_X, K_Y + S, 0).normalize();
      const pivot = new THREE.Group();
      pivot.position.copy(hingeOrigin);

      // Local coordinates relative to hingeOrigin
      const p0: Vec3 = [0, 0, 0];
      const pMid: Vec3 = [side * S, S, 0];
      const pK: Vec3 = [side * K_X, K_Y + S, 0];
      const tri: [Vec3, Vec3, Vec3] = side === -1 ? [p0, pK, pMid] : [p0, pMid, pK];
      const piece = buildOrigamiPiece(
        [tri],
        [[p0, pMid], [pMid, pK], [pK, p0]],
        doublePaperMat,
        creaseMatB
      );
      pivot.add(piece);
      return { pivot, axis };
    }

    const kiteFrontL = createKiteFlap(-1, 1);
    const kiteFrontR = createKiteFlap(1, 1);
    const kiteBackL = createKiteFlap(-1, -1);
    const kiteBackR = createKiteFlap(1, -1);
    phaseBGroup.add(kiteFrontL.pivot, kiteFrontR.pivot, kiteBackL.pivot, kiteBackR.pivot);

    // 3. Front & Back Petal Flaps -> Become the Near Wing and Far Wing!
    // Hinged along the EXACT horizontal petal crease y = K_Y = 0.2929!
    // At angle = 0 (Square Base): points DOWN to (0, -S), exact triangle (K_L, K_R, T=[0,-S])
    // At angle = PI (Bird Base): rotated 180 deg UP to (0, PETAL_TOP_Y = +1.2929)!
    // At Crane (t = 1.0): folds outward & down around the wing-body crease!
    function createPetalWing(zSign: 1 | -1) {
      // Outer hinge at y = K_Y for the Petal Fold (0 -> PI)
      const petalHinge = new THREE.Group();
      petalHinge.position.set(0, K_Y, zSign * 0.024);

      // Local coords relative to (0, K_Y, z):
      // Left waist = (-K_X, 0), Right waist = (+K_X, 0), Tip = (0, -(K_Y + S) = -1.0)
      // Give the wing a crisp central ridge crease (0, -0.45, +zSign*0.035) for faceted 3D paper depth!
      const tipY = -(K_Y + S); // exactly -1.0!
      const midZ = zSign * 0.025;
      const piece = buildOrigamiPiece(
        [
          [[-K_X, 0, 0], [0, tipY, 0], [0, -0.35, midZ]],
          [[0, -0.35, midZ], [0, tipY, 0], [K_X, 0, 0]],
          [[-K_X, 0, 0], [0, -0.35, midZ], [0, 0, midZ * 0.6]],
          [[0, 0, midZ * 0.6], [0, -0.35, midZ], [K_X, 0, 0]],
        ],
        [
          [[-K_X, 0, 0], [0, tipY, 0]],
          [[K_X, 0, 0], [0, tipY, 0]],
          [[-K_X, 0, 0], [K_X, 0, 0]],
          [[0, 0, midZ * 0.6], [0, tipY, 0]],
        ],
        doublePaperMat,
        creaseMatB
      );
      petalHinge.add(piece);
      return petalHinge;
    }

    const nearWingHinge = createPetalWing(1);
    const farWingHinge = createPetalWing(-1);
    phaseBGroup.add(nearWingHinge, farWingHinge);

    // 4. Split Lower Legs (Tail on Left, Neck+Head on Right)
    // In Square Base & Bird Base, the two legs hang down from the waist (y = K_Y) to y = -S (length 1.0).
    // During Narrowing (t = 0.58 -> 0.68), their width tapers cleanly along the centerline.
    // During Inside Reverse Folds (t = 0.68 -> 0.82), Tail pivots up-left and Neck pivots up-right!
    // During Head Reverse Fold (t = 0.82 -> 0.91), Head/Beak pivots forward-down from the neck tip!

    // --- TAIL (Left Leg) ---
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.08, -0.18, 0);
    phaseBGroup.add(tailPivot);

    // Tail mesh extends downward along -Y in Bird Base pose, tapering cleanly into the keel
    const tailPiece = buildOrigamiPiece(
      [
        [[-0.18, 0.16, 0.008], [0.04, 0.16, 0.012], [-0.04, -0.9, 0.0]],
        [[0.04, 0.16, -0.012], [-0.18, 0.16, -0.008], [-0.04, -0.9, 0.0]],
        [[-0.18, 0.16, 0.008], [-0.04, -0.9, 0.0], [-0.18, 0.16, -0.008]],
      ],
      [
        [[-0.18, 0.16, 0.008], [-0.04, -0.9, 0.0]],
        [[0.04, 0.16, 0.012], [-0.04, -0.9, 0.0]],
        [[-0.18, 0.16, -0.008], [-0.04, -0.9, 0.0]],
      ],
      doublePaperMat,
      creaseMatB
    );
    tailPivot.add(tailPiece);

    // --- NECK & HEAD (Right Leg) ---
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0.08, -0.18, 0);
    phaseBGroup.add(neckPivot);

    // Neck shaft tapering cleanly from body keel to head crease
    const neckPiece = buildOrigamiPiece(
      [
        [[-0.04, 0.16, 0.012], [0.18, 0.16, 0.008], [0.08, -0.68, 0.032]],
        [[-0.04, 0.16, 0.012], [0.08, -0.68, 0.032], [-0.02, -0.66, 0.0]],
        [[0.18, 0.16, -0.008], [-0.04, 0.16, -0.012], [-0.02, -0.66, 0.0]],
        [[0.18, 0.16, -0.008], [-0.02, -0.66, 0.0], [0.08, -0.68, -0.032]],
        [[0.18, 0.16, 0.008], [0.08, -0.68, 0.032], [0.08, -0.68, -0.032]],
        [[0.18, 0.16, 0.008], [0.08, -0.68, -0.032], [0.18, 0.16, -0.008]],
      ],
      [
        [[0.18, 0.16, 0.008], [0.08, -0.68, 0.032]],
        [[-0.04, 0.16, 0.012], [-0.02, -0.66, 0.0]],
        [[0.18, 0.16, -0.008], [0.08, -0.68, -0.032]],
      ],
      doublePaperMat,
      creaseMatB
    );
    neckPivot.add(neckPiece);

    // Head & Beak hinged at the tip of the neck!
    // At angle = 0 (Bird Base / Reverse Fold): continues straight along -Y to y = -0.94
    // At Head Reverse Fold (t = 0.82 -> 0.91): folds crisply forward/down into the iconic crane beak!
    const headPivot = new THREE.Group();
    headPivot.position.set(0.03, -0.66, 0);
    neckPivot.add(headPivot);

    const headPiece = buildOrigamiPiece(
      [
        [[-0.05, 0.02, 0.038], [0.07, 0.0, 0.038], [0.01, -0.4, 0.0]],
        [[0.07, 0.0, -0.038], [-0.05, 0.02, -0.038], [0.01, -0.4, 0.0]],
        [[0.07, 0.0, 0.038], [0.07, 0.0, -0.038], [0.01, -0.4, 0.0]],
        [[-0.05, 0.02, -0.038], [-0.05, 0.02, 0.038], [0.01, -0.4, 0.0]],
      ],
      [
        [[0.07, 0.0, 0.038], [0.01, -0.4, 0.0]],
        [[-0.05, 0.02, 0.038], [0.01, -0.4, 0.0]],
        [[0.07, 0.0, -0.038], [0.01, -0.4, 0.0]],
      ],
      doublePaperMat,
      creaseMatB
    );
    headPivot.add(headPiece);

    // Grounded soft shadow
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    sgrad.addColorStop(0, 'rgba(28, 27, 25, 0.13)');
    sgrad.addColorStop(0.6, 'rgba(28, 27, 25, 0.04)');
    sgrad.addColorStop(1, 'rgba(28, 27, 25, 0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 1.0),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, -1.16, 0);
    scene.add(shadowPlane);

    // ========================================================================
    // Master Origami Update Function
    // ========================================================================
    function updateOrigami(t: number, flapPhase: number) {
      const inPhaseA = t < 0.28;
      phaseAGroup.visible = inPhaseA;
      phaseBGroup.visible = !inPhaseA;

      if (inPhaseA) {
        const verts = computePhaseAVertices(t);
        const posAttr = phaseAGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        for (let i = 0; i < PHASE_A_TRIS.length; i++) {
          const [a, b, c] = PHASE_A_TRIS[i];
          const tri = [verts[a], verts[b], verts[c]];
          const eps = (i - 3.5) * 0.0002 * smoothstep(t * 5);
          for (let j = 0; j < 3; j++) {
            const idx = (i * 3 + j) * 3;
            arr[idx] = tri[j][0];
            arr[idx + 1] = tri[j][1];
            arr[idx + 2] = tri[j][2] + eps;
          }
        }
        posAttr.needsUpdate = true;
        phaseAGeo.computeVertexNormals();

        const eAttr = phaseAEdgeGeo.getAttribute('position') as THREE.BufferAttribute;
        const earr = eAttr.array as Float32Array;
        for (let i = 0; i < PHASE_A_EDGES.length; i++) {
          const [u, v] = PHASE_A_EDGES[i];
          earr[i * 6] = verts[u][0];
          earr[i * 6 + 1] = verts[u][1];
          earr[i * 6 + 2] = verts[u][2] + 0.003;
          earr[i * 6 + 3] = verts[v][0];
          earr[i * 6 + 4] = verts[v][1];
          earr[i * 6 + 5] = verts[v][2] + 0.003;
        }
        eAttr.needsUpdate = true;

        // Subtle crease lines appear as folding begins
        creaseMatA.opacity = rangeT(t, 0.02, 0.12) * 0.34;

        // Start completely upright (rotate +45 deg around Z to counter diamond coords -> upright square!)
        // Then gently rotate onto diamond corner as folding starts (t = 0.00 -> 0.06)
        const diamondTurn = rangeT(t, 0.0, 0.06);
        phaseAGroup.rotation.z = -(1 - diamondTurn) * (Math.PI / 4);
      } else {
        // --- PHASE B: Square Base (0.28) -> Bird Base (0.58) -> Reverse Folds (0.82) -> Crane (1.00) ---

        // 1. Kite Fold (t = 0.28 -> 0.41): 4 side flaps rotate 180 deg inward around 22.5 deg creases
        //    Then during Petal Fold (0.41 -> 0.56), the kite flaps tuck cleanly inside the narrow waist!
        const kiteIn = rangeT(t, 0.28, 0.41);
        const petalUp = rangeT(t, 0.41, 0.58);
        const kiteAngle = kiteIn * Math.PI * 0.98;

        kiteFrontL.pivot.setRotationFromAxisAngle(kiteFrontL.axis, kiteAngle);
        kiteFrontR.pivot.setRotationFromAxisAngle(kiteFrontR.axis, -kiteAngle);
        kiteBackL.pivot.setRotationFromAxisAngle(kiteBackL.axis, -kiteAngle);
        kiteBackR.pivot.setRotationFromAxisAngle(kiteBackR.axis, kiteAngle);

        // Once petal fold lifts past halfway, the tucked kite flaps narrow smoothly into the body waist
        const kiteScale = 1 - 0.98 * rangeT(t, 0.47, 0.58);
        kiteFrontL.pivot.visible = kiteScale > 0.03;
        kiteFrontR.pivot.visible = kiteScale > 0.03;
        kiteBackL.pivot.visible = kiteScale > 0.03;
        kiteBackR.pivot.visible = kiteScale > 0.03;
        kiteFrontL.pivot.scale.setScalar(kiteScale);
        kiteFrontR.pivot.scale.setScalar(kiteScale);
        kiteBackL.pivot.scale.setScalar(kiteScale);
        kiteBackR.pivot.scale.setScalar(kiteScale);

        // 2. Petal Fold (0.41 -> 0.58) -> Bird Base wings pointing straight UP (+Y)
        //    Then Wings Fold Down (0.85 -> 1.00) -> Graceful spread origami wings!
        const wingsDown = rangeT(t, 0.85, 1.0);

        // Subtle wing flap when at t = 1
        const flapStrength = t > 0.96 && flapPhase !== 0 ? rangeT(t, 0.96, 1.0) : 0;
        const nearFlap = Math.sin(flapPhase) * 0.19 * flapStrength;
        const farFlap = Math.sin(flapPhase - 0.28) * 0.17 * flapStrength;

        // Near wing (front):
        //   At t=0.28 (Square Base): rotX = 0 (points down to -S)
        //   At t=0.58 (Bird Base): rotX = -PI (swings forward +Z and UP to +1.2929!)
        //   At t=1.00 (Crane): folds outward toward +Z and sweeps slightly back-left like the Norigami crane!
        nearWingHinge.rotation.order = 'XYZ';
        nearWingHinge.rotation.x = -petalUp * Math.PI + wingsDown * 0.72 + nearFlap;
        nearWingHinge.rotation.z = wingsDown * 0.46;
        nearWingHinge.rotation.y = -wingsDown * 0.16;
        nearWingHinge.position.set(
          -0.02 * wingsDown,
          lerp(K_Y, 0.02, wingsDown),
          0.024 + 0.1 * wingsDown
        );
        nearWingHinge.scale.set(
          lerp(1, 1.06, wingsDown),
          lerp(1, 1.08, petalUp) * lerp(1, 1.12, wingsDown),
          1
        );

        // Far wing (back):
        //   At t=0.28 (Square Base): rotX = 0 (points down)
        //   At t=0.58 (Bird Base): rotX = +PI (swings backward -Z and UP to +1.2929!)
        //   At t=1.00 (Crane): folds outward toward -Z and holds tall dramatic origami poise!
        farWingHinge.rotation.order = 'XYZ';
        farWingHinge.rotation.x = petalUp * Math.PI - wingsDown * 0.56 - farFlap;
        farWingHinge.rotation.z = -wingsDown * 0.12;
        farWingHinge.rotation.y = wingsDown * 0.16;
        farWingHinge.position.set(
          0.04 * wingsDown,
          lerp(K_Y, 0.04, wingsDown),
          -0.024 - 0.1 * wingsDown
        );
        farWingHinge.scale.set(
          lerp(1, 1.02, wingsDown),
          lerp(1, 1.08, petalUp) * lerp(1, 1.16, wingsDown),
          1
        );

        // 3. Body diamond gently puffs in Z as wings fold down (classic Orizuru body puff!)
        bodyCore.scale.set(
          lerp(1, 0.92, wingsDown),
          lerp(1, 0.72, wingsDown),
          lerp(1, 4.8, wingsDown)
        );
        bodyCore.position.y = lerp(0, -0.18, wingsDown);

        // 4. Lower Legs (Tail & Neck):
        //    Visible once Petal Fold lifts (t > 0.42), narrowed during 0.58 -> 0.68,
        //    then Inside Reverse Folded upward & outward during 0.68 -> 0.82!
        const legsVisible = rangeT(t, 0.44, 0.56);
        const narrow = rangeT(t, 0.58, 0.68);
        const reverseFold = rangeT(t, 0.68, 0.82);

        tailPivot.visible = legsVisible > 0.02;
        neckPivot.visible = legsVisible > 0.02;

        // Taper width as legs narrow
        const legWidth = lerp(1.0, 0.58, narrow);
        const legLen = lerp(0.68, 1.05, legsVisible) * lerp(1.0, 1.15, reverseFold);

        // Tail pivots from straight down (0) -> up-left (~ -112 deg = -1.96 rad)
        const tailFlex = Math.sin(flapPhase) * 0.075 * flapStrength;
        tailPivot.position.set(
          lerp(-0.08, -0.22, reverseFold),
          lerp(-0.08, -0.16, reverseFold),
          0
        );
        tailPivot.rotation.z = -reverseFold * 1.98 - tailFlex;
        tailPivot.scale.set(legWidth, legLen, 1);

        // Neck pivots from straight down (0) -> up-right (~ +134 deg = +2.34 rad)
        const headNod = Math.sin(flapPhase) * 0.085 * flapStrength;
        neckPivot.position.set(
          lerp(0.08, 0.24, reverseFold),
          lerp(-0.08, -0.16, reverseFold),
          0
        );
        neckPivot.rotation.z = reverseFold * 2.34 - headNod;
        neckPivot.scale.set(legWidth, legLen, 1);

        // 5. Head Inside-Reverse Fold (t = 0.82 -> 0.91):
        //    Tip of neck folds crisply forward (~ -84 deg = -1.46 rad) into the iconic beak!
        const headFold = rangeT(t, 0.82, 0.91);
        headPivot.rotation.z = -headFold * 1.46 - headNod * 0.6;
      }

      // Smooth architectural 3D camera/stage orientation across the 5 milestones
      // t=0.00: dead-on flat Notion table
      // t=0.28: gentle 3/4 view of Square Base diamond
      // t=0.58: clear 3/4 view of elongated Bird Base
      // t=0.82: open 3/4 view showing rising neck & tail between wings
      // t=1.00: classic Norigami crane profile (slight 3/4 depth)
      let baseRotY = 0;
      let baseRotX = 0;
      let basePosY = 0;

      if (t <= 0.28) {
        const k = rangeT(t, 0.03, 0.28);
        const halfLift = Math.sin(rangeT(t, 0.04, 0.24) * Math.PI) * 0.34;
        baseRotY = lerp(0, -0.32, k);
        baseRotX = lerp(0, 0.14, k);
        basePosY = lerp(0, 0.04, k) + halfLift;
      } else if (t <= 0.58) {
        const k = rangeT(t, 0.28, 0.58);
        baseRotY = lerp(-0.34, -0.26, k);
        baseRotX = lerp(0.14, 0.12, k);
        basePosY = lerp(0.02, -0.12, k);
      } else if (t <= 0.82) {
        const k = rangeT(t, 0.58, 0.82);
        baseRotY = lerp(-0.26, -0.22, k);
        baseRotX = lerp(0.12, 0.1, k);
        basePosY = lerp(-0.12, -0.06, k);
      } else {
        const k = rangeT(t, 0.82, 1.0);
        baseRotY = lerp(-0.22, -0.26, k);
        baseRotX = lerp(0.1, 0.14, k);
        basePosY = lerp(-0.06, 0.04, k);
      }

      rootGroup.rotation.y = baseRotY + stateRef.current.smoothPointerX * 0.3;
      rootGroup.rotation.x = baseRotX + stateRef.current.smoothPointerY * 0.18;
      rootGroup.position.y =
        basePosY + (t > 0.96 && flapPhase !== 0 ? Math.sin(flapPhase) * 0.022 : 0);

      const shadowScale = lerp(1.0, 0.86, smoothstep(t));
      shadowPlane.scale.set(shadowScale, shadowScale, 1);
      (shadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.35 * smoothstep(t);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      stateRef.current.pointerX = Math.max(-1, Math.min(1, nx));
      stateRef.current.pointerY = Math.max(-1, Math.min(1, ny));
    };
    const onPointerLeave = () => {
      stateRef.current.pointerX = 0;
      stateRef.current.pointerY = 0;
    };
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    let rafId = 0;
    let lastTime = performance.now();
    let startDelay = stateRef.current.playing ? 0.6 : 0;
    let uiSyncAccum = 0;

    updateOrigami(stateRef.current.t, 0);
    renderer.render(scene, camera);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;

      s.smoothPointerX += (s.pointerX - s.smoothPointerX) * Math.min(1, dt * 6);
      s.smoothPointerY += (s.pointerY - s.smoothPointerY) * Math.min(1, dt * 6);

      if (s.playing) {
        if (startDelay > 0) {
          startDelay = Math.max(0, startDelay - dt);
        } else if (s.pauseTimer > 0) {
          s.pauseTimer = Math.max(0, s.pauseTimer - dt);
        } else {
          // Deliberately slow (~10.5s active motion + 3 x 0.35s beats ≈ 11.5s total)
          const speed = 0.095;
          const delta = s.targetT - s.t;
          const dir = Math.sign(delta);
          const step = speed * dt;

          if (Math.abs(delta) <= step) {
            s.t = s.targetT;
            s.playing = false;
            setIsPlaying(false);
            setProgress(s.t);
          } else {
            const nextT = s.t + dir * step;
            // Check if crossing a major origami milestone for a brief 0.35s inspection beat
            let hitMilestone = -1;
            for (let i = 0; i < MILESTONES.length; i++) {
              const m = MILESTONES[i];
              if (
                i !== s.lastMilestone &&
                ((dir > 0 && s.t < m && nextT >= m) || (dir < 0 && s.t > m && nextT <= m))
              ) {
                hitMilestone = i;
                break;
              }
            }

            if (hitMilestone !== -1) {
              s.t = MILESTONES[hitMilestone];
              s.lastMilestone = hitMilestone;
              s.pauseTimer = 0.35;
              setProgress(s.t);
            } else {
              s.t = nextT;
              uiSyncAccum += dt;
              if (uiSyncAccum >= 0.04) {
                uiSyncAccum = 0;
                setProgress(s.t);
              }
            }
          }
        }
      }

      if (s.t >= 0.99 && !s.reducedMotion && !s.manualOverride) {
        s.flapTime += dt * 2.8;
      } else {
        s.flapTime = 0;
      }

      updateOrigami(s.t, s.flapTime);
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      phaseAGeo.dispose();
      phaseAEdgeGeo.dispose();
      frontTableMat.dispose();
      backPaperMat.dispose();
      doublePaperMat.dispose();
      creaseMatA.dispose();
      creaseMatB.dispose();
      tableTex.dispose();
      paperTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
    };
  }, []);

  const handleToggleFold = () => {
    const s = stateRef.current;
    s.manualOverride = false;
    s.pauseTimer = 0;
    s.lastMilestone = -1;
    const shouldFold = s.t < 0.5;
    s.targetT = shouldFold ? 1 : 0;
    if (s.reducedMotion) {
      s.t = s.targetT;
      s.playing = false;
      setProgress(s.t);
      setIsPlaying(false);
    } else {
      s.playing = true;
      setIsPlaying(true);
    }
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value) / 100;
    const s = stateRef.current;
    s.playing = false;
    s.pauseTimer = 0;
    s.lastMilestone = -1;
    s.t = next;
    s.targetT = next;
    setIsPlaying(false);
    setProgress(next);
  };

  const handleJumpStage = (target: number) => {
    const s = stateRef.current;
    s.manualOverride = false;
    s.pauseTimer = 0;
    s.lastMilestone = -1;
    s.targetT = target;
    if (s.reducedMotion) {
      s.t = target;
      s.playing = false;
      setProgress(target);
      setIsPlaying(false);
    } else {
      s.playing = true;
      setIsPlaying(true);
    }
  };

  const activeStageIndex = getStageIndex(progress);
  const activeStage = STAGES[activeStageIndex];
  const pct = Math.round(progress * 100);
  const buttonLabel =
    progress < 0.5 ? (isPlaying ? 'Folding…' : 'Fold') : isPlaying ? 'Unfolding…' : 'Unfold';

  return (
    <div className="fold-card">
      <div
        className="fold-stage"
        ref={mountRef}
        role="img"
        aria-label={`Interactive 3D traditional origami crane fold: ${activeStage.label} (${pct}% folded)`}
      />

      <div className="fold-controls">
        <div className="fold-controls__top">
          <button
            type="button"
            className="fold-btn"
            onClick={handleToggleFold}
            aria-label={progress < 0.5 ? 'Fold table into crane' : 'Unfold crane back to table'}
          >
            {buttonLabel}
          </button>

          <label className="fold-scrubber" aria-label="Origami fold progress">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={handleScrub}
            />
          </label>

          <span className="fold-pct" aria-live="polite">
            {pct}%
          </span>
        </div>

        <div className="fold-stages" role="group" aria-label="Origami fold stages">
          {STAGES.map((stage, idx) => (
            <button
              key={stage.id}
              type="button"
              className={`fold-stage-pill ${idx === activeStageIndex ? 'is-active' : ''}`}
              onClick={() => handleJumpStage(stage.target)}
              aria-current={idx === activeStageIndex ? 'step' : undefined}
            >
              {stage.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
