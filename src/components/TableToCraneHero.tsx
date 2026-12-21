import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

type Vec3 = [number, number, number];

const STAGES = [
  { id: '01', label: '01 · Database', target: 0 },
  { id: '02', label: '02 · Crease & Fold', target: 0.35 },
  { id: '03', label: '03 · Bird Base', target: 0.68 },
  { id: '04', label: '04 · Norigami Crane', target: 1 },
] as const;

function getStageIndex(t: number): number {
  if (t < 0.25) return 0;
  if (t < 0.55) return 1;
  if (t < 0.82) return 2;
  return 3;
}

// 22 vertices on the flat square [-1, 1] x [-1, 1]
// 0:C, 1:N, 2:E, 3:S, 4:W
// 5:iTL, 6:wN1, 7:wN2, 8:TL (Near Wing tip)
// 9:iBR, 10:wF1, 11:wF2, 12:BR (Far Wing tip)
// 13:iBL, 14:t1, 15:t2, 16:BL (Tail tip)
// 17:iTR, 18:hTop, 19:hRight, 20:hMid, 21:TR (Beak tip)

const POSE_0: Vec3[] = [
  [0, 0, 0],
  [0, 1, 0],
  [1, 0, 0],
  [0, -1, 0],
  [-1, 0, 0],
  [-0.42, 0.42, 0],
  [-0.5, 1, 0],
  [-1, 0.5, 0],
  [-1, 1, 0],
  [0.42, -0.42, 0],
  [1, -0.5, 0],
  [0.5, -1, 0],
  [1, -1, 0],
  [-0.45, -0.45, 0],
  [-1, -0.5, 0],
  [-0.5, -1, 0],
  [-1, -1, 0],
  [0.45, 0.45, 0],
  [0.68, 1, 0],
  [1, 0.68, 0],
  [0.72, 0.72, 0],
  [1, 1, 0],
];

// Stage 2 (t = 0.35): Crease & Fold — four corners fold forward/inward revealing Persimmon reverse
const POSE_1: Vec3[] = [
  [0, 0, -0.1],
  [0, 0.88, 0.06],
  [0.88, 0, 0.06],
  [0, -0.88, 0.06],
  [-0.88, 0, 0.06],
  [-0.42, 0.42, 0.02],
  [-0.22, 0.72, 0.34],
  [-0.72, 0.22, 0.34],
  [-0.18, 0.24, 0.58],
  [0.42, -0.42, 0.02],
  [0.72, -0.22, 0.34],
  [0.22, -0.72, 0.34],
  [0.18, -0.24, 0.58],
  [-0.45, -0.45, 0.02],
  [-0.74, -0.26, 0.28],
  [-0.26, -0.74, 0.28],
  [-0.24, -0.24, 0.5],
  [0.45, 0.45, 0.02],
  [0.36, 0.74, 0.28],
  [0.74, 0.36, 0.28],
  [0.44, 0.44, 0.36],
  [0.24, 0.24, 0.52],
];

// Stage 3 (t = 0.68): Bird Base — elongated diamond with rising wings, emerging neck & tail
const POSE_2: Vec3[] = [
  [0.04, -0.02, -0.01],
  [0.08, -0.28, 0.22],
  [0.36, -0.14, 0.0],
  [0.06, -0.28, -0.22],
  [-0.34, -0.14, 0.03],
  [-0.06, -0.14, 0.24],
  [-0.18, 0.38, 0.29],
  [-0.44, 0.26, 0.19],
  [-0.54, 0.96, 0.34],
  [0.08, -0.14, -0.24],
  [0.2, 0.38, -0.29],
  [-0.06, 0.34, -0.22],
  [0.0, 1.02, -0.32],
  [-0.28, -0.2, 0.02],
  [-0.64, -0.14, 0.06],
  [-0.62, -0.24, -0.04],
  [-1.08, -0.16, 0.01],
  [0.32, -0.16, 0.0],
  [0.54, 0.52, -0.04],
  [0.64, 0.44, 0.06],
  [0.57, 0.48, 0.03],
  [0.8, 0.84, 0.0],
];

// Stage 4 (t = 1.0): Sculptural 3D Persimmon Terracotta Norigami Crane
const POSE_3: Vec3[] = [
  [0.05, -0.04, 0.0],
  [0.08, -0.38, 0.24],
  [0.42, -0.22, 0.0],
  [0.08, -0.38, -0.24],
  [-0.34, -0.18, 0.02],
  // Near wing (5..8) — broad faceted origami wing
  [-0.02, -0.18, 0.28],
  [-0.24, 0.3, 0.48],
  [-0.66, 0.12, 0.24],
  [-0.98, 0.94, 0.48],
  // Far wing (9..12)
  [0.1, -0.14, -0.26],
  [0.3, 0.34, -0.42],
  [-0.04, 0.36, -0.34],
  [0.06, 1.12, -0.5],
  // Tail (13..16)
  [-0.28, -0.22, 0.02],
  [-0.76, -0.18, 0.07],
  [-0.74, -0.28, -0.05],
  [-1.4, -0.3, 0.0],
  // Neck, head & beak (17..21)
  [0.34, -0.2, 0.0],
  [0.64, 0.8, -0.05],
  [0.72, 0.64, 0.07],
  [0.66, 0.72, 0.04],
  [1.14, 0.6, 0.0],
];

// 26 CCW triangles tiling [-1, 1] x [-1, 1] seamlessly
const TRIANGLES: [number, number, number][] = [
  // Top-Left (Near Wing)
  [0, 1, 5],
  [0, 5, 4],
  [5, 1, 6],
  [5, 6, 8],
  [5, 8, 7],
  [5, 7, 4],
  // Bottom-Right (Far Wing)
  [0, 3, 9],
  [0, 9, 2],
  [9, 3, 11],
  [9, 11, 12],
  [9, 12, 10],
  [9, 10, 2],
  // Bottom-Left (Tail)
  [0, 4, 13],
  [0, 13, 3],
  [13, 4, 14],
  [13, 14, 16],
  [13, 16, 15],
  [13, 15, 3],
  // Top-Right (Neck, Head & Beak)
  [0, 2, 17],
  [0, 17, 1],
  [17, 2, 19],
  [17, 19, 20],
  [17, 20, 18],
  [17, 18, 1],
  [20, 19, 21],
  [20, 21, 18],
];

// Unique crease edges for subtle origami fold lines
const CREASE_EDGES: [number, number][] = (() => {
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  for (const [a, b, c] of TRIANGLES) {
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      const k = u < v ? `${u}-${v}` : `${v}-${u}`;
      if (!seen.has(k)) {
        seen.add(k);
        edges.push([u, v]);
      }
    }
  }
  return edges;
})();

function smoothstep(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
}

function lerpVec3(a: Vec3, b: Vec3, k: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

function rotatePointAroundAxis(
  p: Vec3,
  origin: Vec3,
  axis: Vec3,
  angle: number
): Vec3 {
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

function computeVertices(t: number, flapPhase: number): Vec3[] {
  const out: Vec3[] = new Array(22);
  let fromPose = POSE_0;
  let toPose = POSE_1;
  let local = 0;

  if (t <= 0.35) {
    fromPose = POSE_0;
    toPose = POSE_1;
    local = smoothstep(t / 0.35);
  } else if (t <= 0.68) {
    fromPose = POSE_1;
    toPose = POSE_2;
    local = smoothstep((t - 0.35) / 0.33);
  } else {
    fromPose = POSE_2;
    toPose = POSE_3;
    local = smoothstep((t - 0.68) / 0.32);
  }

  for (let i = 0; i < 22; i++) {
    out[i] = lerpVec3(fromPose[i], toPose[i], local);
  }

  // Gentle wing flap + synchronized head/tail flex when resolved into the crane (t > 0.94)
  if (t > 0.94 && flapPhase !== 0) {
    const strength = smoothstep((t - 0.94) / 0.06);
    const wave = Math.sin(flapPhase);
    const farWave = Math.sin(flapPhase - 0.25);

    // Near wing flaps around near body hinge
    const nearOrigin: Vec3 = out[5];
    const nearAngle = wave * 0.22 * strength;
    for (const idx of [6, 7, 8]) {
      out[idx] = rotatePointAroundAxis(out[idx], nearOrigin, [0.85, 0.2, -0.3], nearAngle);
    }

    // Far wing flaps in opposite Z direction around far body hinge
    const farOrigin: Vec3 = out[9];
    const farAngle = -farWave * 0.2 * strength;
    for (const idx of [10, 11, 12]) {
      out[idx] = rotatePointAroundAxis(out[idx], farOrigin, [0.85, 0.2, 0.3], farAngle);
    }

    // Subtle head nod & tail flex (habataku tsuru)
    const headOrigin: Vec3 = out[17];
    const headAngle = -wave * 0.09 * strength;
    for (const idx of [18, 19, 20, 21]) {
      out[idx] = rotatePointAroundAxis(out[idx], headOrigin, [0, 0, 1], headAngle);
    }

    const tailOrigin: Vec3 = out[13];
    const tailAngle = wave * 0.08 * strength;
    for (const idx of [14, 15, 16]) {
      out[idx] = rotatePointAroundAxis(out[idx], tailOrigin, [0, 0, 1], tailAngle);
    }
  }

  return out;
}

function createNotionTableTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // White paper card base
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const pad = 44;
  const innerW = size - pad * 2;

  // Outer card subtle frame
  ctx.strokeStyle = '#D5CEC2';
  ctx.lineWidth = 6;
  ctx.strokeRect(2, 2, size - 4, size - 4);

  // Top database bar
  ctx.fillStyle = '#F9F7F3';
  ctx.fillRect(4, 4, size - 8, 108);
  ctx.strokeStyle = '#E6E1D8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 112);
  ctx.lineTo(size - 4, 112);
  ctx.stroke();

  // Table view icon (3 crisp horizontal bars)
  ctx.fillStyle = '#66615B';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(pad, 45 + i * 10, 26, 3.5);
  }

  // Database title
  ctx.fillStyle = '#1C1B19';
  ctx.font = '600 30px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Operations Hub · Table View', pad + 40, 58);

  // Subtle record count pill on right
  ctx.fillStyle = '#EFEBE3';
  roundRect(ctx, size - pad - 134, 38, 134, 40, 20);
  ctx.fill();
  ctx.fillStyle = '#66615B';
  ctx.font = '500 19px "IBM Plex Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('6 systems', size - pad - 67, 59);
  ctx.textAlign = 'left';

  // Column layout
  const colWidths = [
    Math.round(innerW * 0.37),
    Math.round(innerW * 0.23),
    Math.round(innerW * 0.2),
    innerW - Math.round(innerW * 0.37) - Math.round(innerW * 0.23) - Math.round(innerW * 0.2),
  ];
  const colX = [pad];
  for (let i = 0; i < 3; i++) colX.push(colX[i] + colWidths[i]);

  // Column header row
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

  // Rows
  const rows: {
    system: string;
    status: string;
    pillBg: string;
    pillFg: string;
    area: string;
    cadence: string;
  }[] = [
    {
      system: 'Client Onboarding',
      status: 'Active',
      pillBg: '#EAF0E4',
      pillFg: '#4B5E3B',
      area: 'Delivery',
      cadence: 'Weekly',
    },
    {
      system: 'Quarterly OKRs',
      status: 'In Review',
      pillBg: '#E9EEF6',
      pillFg: '#3B4D7A',
      area: 'Strategy',
      cadence: 'Quarterly',
    },
    {
      system: 'Design System',
      status: 'Shipped',
      pillBg: '#FBF1EB',
      pillFg: '#A14D29',
      area: 'Brand',
      cadence: 'Ongoing',
    },
    {
      system: 'Sprint Triage',
      status: 'Active',
      pillBg: '#EAF0E4',
      pillFg: '#4B5E3B',
      area: 'Product',
      cadence: 'Bi-weekly',
    },
    {
      system: 'Hiring Pipeline',
      status: 'Planned',
      pillBg: '#F7F0DF',
      pillFg: '#8A6B26',
      area: 'People',
      cadence: 'Monthly',
    },
    {
      system: 'Knowledge Wiki',
      status: 'Shipped',
      pillBg: '#FBF1EB',
      pillFg: '#A14D29',
      area: 'Ops',
      cadence: 'Continuous',
    },
  ];

  const rowStartY = headerY + headerH;
  const rowH = 122;

  rows.forEach((row, idx) => {
    const y = rowStartY + idx * rowH;
    ctx.fillStyle = idx % 2 === 0 ? '#FFFFFF' : '#FDFCF9';
    ctx.fillRect(4, y, size - 8, rowH);

    // Row divider
    ctx.strokeStyle = '#E6E1D8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, y + rowH);
    ctx.lineTo(size - 4, y + rowH);
    ctx.stroke();

    const midY = y + rowH / 2 + 1;

    // System name
    ctx.fillStyle = '#1C1B19';
    ctx.font = '600 25px "IBM Plex Sans", -apple-system, sans-serif';
    ctx.fillText(row.system, colX[0] + 16, midY);

    // Status pill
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

    // Area
    ctx.fillStyle = '#47433E';
    ctx.font = '400 22px "IBM Plex Sans", -apple-system, sans-serif';
    ctx.fillText(row.area, colX[2] + 16, midY);

    // Cadence
    ctx.fillStyle = '#66615B';
    ctx.fillText(row.cadence, colX[3] + 16, midY);
  });

  // Vertical column hairlines
  ctx.strokeStyle = '#ECE7DF';
  ctx.lineWidth = 2;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(colX[i], headerY);
    ctx.lineTo(colX[i], rowStartY + rows.length * rowH);
    ctx.stroke();
  }

  // Quiet Notion "+ New" footer row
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

function createPersimmonPaperTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm luminous Persimmon Terracotta base matching Norigami palette
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#F0C0A0');
  grad.addColorStop(0.52, '#E29E77');
  grad.addColorStop(1, '#CC7649');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle deterministic washi paper fibers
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
      i % 2 === 0 ? 'rgba(248, 224, 206, 0.14)' : 'rgba(124, 54, 27, 0.10)';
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

  // Mutable animation state read by the Three.js rAF loop
  const stateRef = useRef({
    t: 0,
    targetT: 1,
    playing: true,
    direction: 1 as 1 | -1,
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
      const clamped = Math.max(0, Math.min(1, parseFloat(tParam)));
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

    // Scene setup
    const scene = new THREE.Scene();
    const width = container.clientWidth || 560;
    const height = container.clientHeight || 460;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 0.12, 4.1);
    camera.lookAt(0, 0, 0);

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

    // Warm Japandi studio lighting — balanced for bright white table & luminous Persimmon facets
    const ambient = new THREE.AmbientLight('#FFFDF9', 1.55);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#FFF7EC', 1.45);
    keyLight.position.set(2.4, 3.6, 4.2);
    scene.add(keyLight);

    const nearWingFill = new THREE.DirectionalLight('#FFF2E4', 1.15);
    nearWingFill.position.set(-3.4, 2.6, 3.8);
    scene.add(nearWingFill);

    const rimLight = new THREE.DirectionalLight('#F5D0B5', 0.75);
    rimLight.position.set(0.4, 2.4, -3.4);
    scene.add(rimLight);

    // Build non-indexed BufferGeometry (26 triangles * 3 vertices = 78 verts) for crisp flat shading
    const triCount = TRIANGLES.length;
    const positions = new Float32Array(triCount * 3 * 3);
    const uvs = new Float32Array(triCount * 3 * 2);

    for (let i = 0; i < triCount; i++) {
      const [a, b, c] = TRIANGLES[i];
      const verts = [a, b, c];
      for (let j = 0; j < 3; j++) {
        const v = POSE_0[verts[j]];
        const uvIdx = (i * 3 + j) * 2;
        uvs[uvIdx] = (v[0] + 1) * 0.5;
        uvs[uvIdx + 1] = (v[1] + 1) * 0.5;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const tableTex = createNotionTableTexture();
    const paperTex = createPersimmonPaperTexture();

    // Front face (Notion table at t=0, true white paper & crisp sumi ink with natural 3D fold shading)
    const frontMat = new THREE.MeshStandardMaterial({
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

    // Back face (Warm Persimmon Terracotta paper with crisp origami facet shading)
    const backMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.BackSide,
      flatShading: true,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    // Secondary pure-Persimmon front material that replaces any inward-facing table facets once folded
    const frontPaperMat = new THREE.MeshStandardMaterial({
      map: paperTex,
      color: new THREE.Color('#F2C8AC'),
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.FrontSide,
      flatShading: true,
      transparent: true,
      opacity: 0,
    });

    const origamiGroup = new THREE.Group();
    scene.add(origamiGroup);

    const frontMesh = new THREE.Mesh(geometry, frontMat);
    const backMesh = new THREE.Mesh(geometry, backMat);
    const frontPaperOverlay = new THREE.Mesh(geometry, frontPaperMat);
    origamiGroup.add(frontMesh, backMesh, frontPaperOverlay);

    // Subtle crisp crease lines along fold edges
    const creasePositions = new Float32Array(CREASE_EDGES.length * 2 * 3);
    const creaseGeo = new THREE.BufferGeometry();
    creaseGeo.setAttribute('position', new THREE.BufferAttribute(creasePositions, 3));
    const creaseMat = new THREE.LineBasicMaterial({
      color: '#8E4322',
      transparent: true,
      opacity: 0,
    });
    const creaseLines = new THREE.LineSegments(creaseGeo, creaseMat);
    origamiGroup.add(creaseLines);

    // Soft grounded shadow oval beneath the paper/crane
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    sgrad.addColorStop(0, 'rgba(28, 27, 25, 0.14)');
    sgrad.addColorStop(0.6, 'rgba(28, 27, 25, 0.05)');
    sgrad.addColorStop(1, 'rgba(28, 27, 25, 0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 1.0),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0, -1.16, 0);
    scene.add(shadowPlane);

    function updateGeometry(t: number, flapPhase: number) {
      const verts = computeVertices(t, flapPhase);
      const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;

      for (let i = 0; i < triCount; i++) {
        const [a, b, c] = TRIANGLES[i];
        const tri = [verts[a], verts[b], verts[c]];
        // Tiny deterministic layer epsilon per triangle to prevent any coplanar Z-fighting
        const eps = (i - triCount / 2) * 0.00018 * smoothstep(t * 2.5);
        for (let j = 0; j < 3; j++) {
          const idx = (i * 3 + j) * 3;
          arr[idx] = tri[j][0];
          arr[idx + 1] = tri[j][1];
          arr[idx + 2] = tri[j][2] + eps;
        }
      }
      posAttr.needsUpdate = true;
      geometry.computeVertexNormals();

      // Update crease lines
      const cAttr = creaseGeo.getAttribute('position') as THREE.BufferAttribute;
      const carr = cAttr.array as Float32Array;
      for (let i = 0; i < CREASE_EDGES.length; i++) {
        const [u, v] = CREASE_EDGES[i];
        const idx = i * 6;
        carr[idx] = verts[u][0];
        carr[idx + 1] = verts[u][1];
        carr[idx + 2] = verts[u][2] + 0.002;
        carr[idx + 3] = verts[v][0];
        carr[idx + 4] = verts[v][1];
        carr[idx + 5] = verts[v][2] + 0.002;
      }
      cAttr.needsUpdate = true;

      // Crease lines appear gently as folding begins and stay subtle on the crane
      creaseMat.opacity = smoothstep(t / 0.18) * 0.28;



      // Once folded past the Crease & Fold stage, veil remaining inner front-face
      // pixels into warm Persimmon paper so Stage 3 & Stage 4 are 100% terracotta origami
      const paperVeil = smoothstep((t - 0.42) / 0.22);
      frontPaperMat.opacity = paperVeil;
      frontPaperOverlay.visible = paperVeil > 0.01;
      frontMesh.visible = paperVeil < 0.99;

      // Subtle architectural 3D rotation & elevation through the fold
      const baseRotY =
        t < 0.35
          ? -0.24 * smoothstep(t / 0.35)
          : t < 0.68
            ? -0.24 + 0.08 * smoothstep((t - 0.35) / 0.33)
            : -0.16 - 0.06 * smoothstep((t - 0.68) / 0.32);
      const baseRotX =
        t < 0.35
          ? 0.16 * smoothstep(t / 0.35)
          : 0.16 - 0.06 * smoothstep((t - 0.35) / 0.65);

      origamiGroup.rotation.y = baseRotY + stateRef.current.smoothPointerX * 0.26;
      origamiGroup.rotation.x = baseRotX + stateRef.current.smoothPointerY * 0.16;
      origamiGroup.position.y =
        0.04 * smoothstep(t) + (t > 0.94 ? Math.sin(flapPhase) * 0.025 : 0);

      // Shadow subtly tightens as the square becomes a crane
      const shadowScale = 1 - 0.16 * smoothstep(t);
      shadowPlane.scale.set(shadowScale, shadowScale, 1);
      (shadowPlane.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * smoothstep(t);
    }

    // Resize observer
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

    // Pointer tilt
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

    // Animation loop
    let rafId = 0;
    let lastTime = performance.now();
    let startDelay = stateRef.current.playing ? 0.55 : 0;
    let uiSyncAccum = 0;

    // Render initial frame immediately
    updateGeometry(stateRef.current.t, 0);
    renderer.render(scene, camera);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;

      // Smooth pointer tilt
      s.smoothPointerX += (s.pointerX - s.smoothPointerX) * Math.min(1, dt * 6);
      s.smoothPointerY += (s.pointerY - s.smoothPointerY) * Math.min(1, dt * 6);

      if (s.playing) {
        if (startDelay > 0) {
          startDelay = Math.max(0, startDelay - dt);
        } else {
          const speed = 0.24; // ~4.2 seconds for full fold
          const delta = s.targetT - s.t;
          if (Math.abs(delta) <= speed * dt) {
            s.t = s.targetT;
            s.playing = false;
            setIsPlaying(false);
            setProgress(s.t);
          } else {
            s.t += Math.sign(delta) * speed * dt;
            uiSyncAccum += dt;
            if (uiSyncAccum >= 0.04) {
              uiSyncAccum = 0;
              setProgress(s.t);
            }
          }
        }
      }

      // Gentle wing flap once settled at t = 1 (unless reduced motion or URL snapshot override)
      if (s.t >= 0.99 && !s.reducedMotion && !s.manualOverride) {
        s.flapTime += dt * 3.1;
      } else {
        s.flapTime = 0;
      }

      updateGeometry(s.t, s.flapTime);
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      geometry.dispose();
      creaseGeo.dispose();
      frontMat.dispose();
      backMat.dispose();
      frontPaperMat.dispose();
      creaseMat.dispose();
      tableTex.dispose();
      paperTex.dispose();
      shadowTex.dispose();
      renderer.dispose();
    };
  }, []);

  const handleToggleFold = () => {
    const s = stateRef.current;
    s.manualOverride = false;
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
    s.t = next;
    s.targetT = next;
    setIsPlaying(false);
    setProgress(next);
  };

  const handleJumpStage = (target: number) => {
    const s = stateRef.current;
    s.manualOverride = false;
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
  const buttonLabel = progress < 0.5 ? (isPlaying ? 'Folding…' : 'Fold') : isPlaying ? 'Unfolding…' : 'Unfold';

  return (
    <div className="fold-card">
      <div
        className="fold-stage"
        ref={mountRef}
        role="img"
        aria-label={`Interactive 3D origami transformation: ${activeStage.label} (${pct}% folded)`}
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
