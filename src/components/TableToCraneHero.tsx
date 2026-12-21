import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CRANE_FACES,
  CRANE_MOUNTAIN_EDGES,
  CRANE_NODE_COUNT,
  CRANE_SOLVED_FRAMES,
  CRANE_UVS,
  CRANE_VALLEY_EDGES,
} from '../data/craneSolvedFrames';

type PaperId = 'persimmon' | 'indigo' | 'moss' | 'asanoha';

interface PaperPreset {
  id: PaperId;
  label: string;
  swatch: string;
  mountain: string;
  valley: string;
  accent: string;
  accentHover: string;
  accentTint: string;
}

const PAPER_STORAGE_KEY = 'norigami-hero-paper';

const PAPERS: readonly PaperPreset[] = [
  {
    id: 'persimmon',
    label: 'Persimmon',
    swatch: '#C0673C',
    mountain: '#9C4D2A',
    valley: '#F2DAC7',
    accent: '#C0673C',
    accentHover: '#A14D29',
    accentTint: '#FBF1EB',
  },
  {
    id: 'indigo',
    label: 'Indigo',
    swatch: '#3B4D7A',
    mountain: '#2C3B61',
    valley: '#CFD9EC',
    accent: '#3B4D7A',
    accentHover: '#2A385C',
    accentTint: '#EEF2F7',
  },
  {
    id: 'moss',
    label: 'Moss',
    swatch: '#5E714C',
    mountain: '#48593A',
    valley: '#DCE5D1',
    accent: '#5E714C',
    accentHover: '#465637',
    accentTint: '#F0F4EC',
  },
  {
    id: 'asanoha',
    label: 'Asanoha',
    swatch: 'conic-gradient(from 30deg, #F6EFE3 0 90deg, #C0673C 90deg 180deg, #3B4D7A 180deg 270deg, #B08D3E 270deg 360deg)',
    mountain: '#9E7B64',
    valley: '#F2EAE0',
    accent: '#B5522E',
    accentHover: '#923F21',
    accentTint: '#FAF0EA',
  },
] as const;

function resolveInitialPaper(): PaperId {
  if (typeof window === 'undefined') return 'persimmon';
  const param = new URLSearchParams(window.location.search).get('paper') as PaperId | null;
  if (param && PAPERS.some((p) => p.id === param)) return param;
  try {
    const saved = window.localStorage.getItem(PAPER_STORAGE_KEY) as PaperId | null;
    if (saved && PAPERS.some((p) => p.id === saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return 'persimmon';
}

const STAGES = [
  { id: '01', label: '01 · Data Table', target: 0 },
  { id: '02', label: '02 · Crease Lines', target: 0.18 },
  { id: '03', label: '03 · Folding', target: 0.64 },
  { id: '04', label: '04 · Take Flight', target: 0.90 },
] as const;

function getStageIndex(t: number): number {
  if (t < 0.11) return 0;
  if (t < 0.21) return 1;
  if (t < 0.72) return 2;
  return 3;
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(x: number): number {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
}

function easeInOutCubic(x: number): number {
  const c = clamp01(x);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function rangeT(t: number, start: number, end: number): number {
  return smoothstep((t - start) / (end - start));
}

function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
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
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ============================================================================
// High-DPI Unmistakable Notion Database Table CanvasTexture (1280x1280)
// ============================================================================
function createNotionTableTexture(subtleUnderside = false): THREE.CanvasTexture {
  const size = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = subtleUnderside ? '#F5F0E6' : '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  if (subtleUnderside) {
    for (let i = 0; i < 480; i++) {
      const fx = (((i * 7919) % 1000) / 1000) * size;
      const fy = (((i * 6271) % 1000) / 1000) * size;
      const len = 10 + ((i * 3571) % 24);
      const ang = ((i * 1997) % 628) / 100;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(130, 114, 96, 0.055)' : 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  ctx.save();
  if (subtleUnderside) {
    ctx.globalAlpha = 0.28;
  }

  const pad = 48;
  const innerW = size - pad * 2;

  // Crisp subtle Notion page border
  ctx.strokeStyle = '#E0DFDC';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  // 1. Notion Page Title Bar (Icon + Bold "Operations Hub")
  ctx.fillStyle = '#37352F';
  roundRect(ctx, pad, 52, 42, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pad + 9, 63, 24, 3.5);
  ctx.fillRect(pad + 9, 71, 24, 3.5);
  ctx.fillRect(pad + 9, 79, 17, 3.5);

  ctx.fillStyle = '#37352F';
  ctx.font = '700 40px -apple-system, BlinkMacSystemFont, "Segoe UI", "IBM Plex Sans", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Operations Hub', pad + 58, 74);

  // 2. Notion Database View Tabs (Table [active], Board, Timeline) + Filter · Sort + Blue "New ▾" button
  const tabY = 148;
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  ctx.fillStyle = '#37352F';
  ctx.fillText('Table', pad + 4, tabY);
  // Active tab underline
  ctx.fillStyle = '#37352F';
  ctx.fillRect(pad, tabY + 24, 68, 3.5);

  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  ctx.fillStyle = '#787774';
  ctx.fillText('Board', pad + 102, tabY);
  ctx.fillText('Timeline', pad + 196, tabY);

  // Right toolbar: Filter · Sort · Blue "New ▾" button
  ctx.fillStyle = '#787774';
  ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  ctx.fillText('Filter', size - pad - 270, tabY);
  ctx.fillText('Sort', size - pad - 192, tabY);

  // Iconic Notion Blue "New ▾" CTA
  ctx.fillStyle = '#2383E2';
  roundRect(ctx, size - pad - 122, tabY - 22, 122, 44, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  ctx.fillText('New', size - pad - 100, tabY + 1);
  // Divider & chevron inside New button
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(size - pad - 38, tabY - 14);
  ctx.lineTo(size - pad - 38, tabY + 14);
  ctx.stroke();
  ctx.font = '600 18px -apple-system, sans-serif';
  ctx.fillText('▾', size - pad - 27, tabY + 1);

  // Horizontal divider under tabs
  ctx.strokeStyle = '#E9E9E7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, tabY + 27);
  ctx.lineTo(size - pad, tabY + 27);
  ctx.stroke();

  // 3. Column Header Row: Aa Name | ● Status | ◎ Owner | ⚑ Priority
  const colWidths = [
    Math.round(innerW * 0.37),
    Math.round(innerW * 0.25),
    Math.round(innerW * 0.20),
    Math.round(innerW * 0.18),
  ];
  const colX = [
    pad,
    pad + colWidths[0],
    pad + colWidths[0] + colWidths[1],
    pad + colWidths[0] + colWidths[1] + colWidths[2],
  ];

  const headY = tabY + 28;
  const headH = 66;
  ctx.fillStyle = '#F7F6F3';
  ctx.fillRect(pad, headY, innerW, headH);
  ctx.strokeStyle = '#E9E9E7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(pad, headY + headH);
  ctx.lineTo(size - pad, headY + headH);
  ctx.stroke();

  const headers = ['Aa  Name', '◉  Status', '◎  Owner', '⚑  Priority'];
  ctx.fillStyle = '#787774';
  ctx.font = '500 21px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  headers.forEach((h, idx) => {
    ctx.fillText(h, colX[idx] + 16, headY + headH / 2);
  });

  // 4. Authentic Notion Database Rows with Colored Status Dots & Rounded Pills
  const rows: [
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
    string,
  ][] = [
    ['Client Onboarding', 'In Progress', '#D3E5EF', '#183347', '#2E7CD1', 'Delivery', 'High', '#FFE2DD', '#5D1715'],
    ['Quarterly OKRs', 'Review', '#FDECC8', '#402C1B', '#CB912F', 'Strategy', 'High', '#FFE2DD', '#5D1715'],
    ['Design System', 'Done', '#DBEDDB', '#1C3829', '#448361', 'Brand', 'Medium', '#FDECC8', '#402C1B'],
    ['Sprint Triage', 'In Progress', '#D3E5EF', '#183347', '#2E7CD1', 'Product', 'Medium', '#FDECC8', '#402C1B'],
    ['Vendor Renewal', 'Blocked', '#FFE2DD', '#5D1715', '#D44C47', 'Finance', 'High', '#FFE2DD', '#5D1715'],
    ['Knowledge Wiki', 'Done', '#DBEDDB', '#1C3829', '#448361', 'Ops', 'Low', '#E3E2E0', '#37352F'],
    ['Launch Checklist', 'In Progress', '#D3E5EF', '#183347', '#2E7CD1', 'Growth', 'Medium', '#FDECC8', '#402C1B'],
  ];

  const rowStartY = headY + headH;
  const rowH = 122;

  rows.forEach(([name, status, pillBg, pillFg, dotColor, owner, priority, priBg, priFg], rIdx) => {
    const ry = rowStartY + rIdx * rowH;
    const midY = ry + rowH / 2;

    if (rIdx % 2 === 1) {
      ctx.fillStyle = '#FBFAF8';
      ctx.fillRect(pad, ry, innerW, rowH);
    }

    ctx.strokeStyle = '#E9E9E7';
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(pad, ry + rowH);
    ctx.lineTo(size - pad, ry + rowH);
    ctx.stroke();

    // Small Notion page icon + Name
    ctx.strokeStyle = '#9B9A97';
    ctx.lineWidth = 2;
    roundRect(ctx, colX[0] + 16, midY - 12, 18, 23, 3);
    ctx.stroke();

    ctx.fillStyle = '#37352F';
    ctx.font = '600 25px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
    ctx.fillText(name, colX[0] + 46, midY);

    // Notion Status Pill with colored dot
    ctx.font = '600 21px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
    const statusW = ctx.measureText(status).width;
    const pillW = statusW + 52;
    const pillH = 42;
    ctx.fillStyle = pillBg;
    roundRect(ctx, colX[1] + 16, midY - pillH / 2, pillW, pillH, 21);
    ctx.fill();

    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(colX[1] + 35, midY, 6.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pillFg;
    ctx.fillText(status, colX[1] + 50, midY + 1);

    // Owner with subtle avatar circle
    ctx.fillStyle = '#E9E9E7';
    ctx.beginPath();
    ctx.arc(colX[2] + 28, midY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#55534E';
    ctx.font = '600 16px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(owner[0], colX[2] + 28, midY + 1);
    ctx.textAlign = 'left';

    ctx.fillStyle = '#37352F';
    ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
    ctx.fillText(owner, colX[2] + 52, midY);

    // Priority tag
    ctx.font = '600 19px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
    const priW = ctx.measureText(priority).width + 30;
    ctx.fillStyle = priBg;
    roundRect(ctx, colX[3] + 16, midY - 18, priW, 36, 8);
    ctx.fill();
    ctx.fillStyle = priFg;
    ctx.fillText(priority, colX[3] + 31, midY + 1);
  });

  // Vertical column guides
  ctx.strokeStyle = '#E9E9E7';
  ctx.lineWidth = 1.5;
  for (let c = 1; c < colX.length; c++) {
    ctx.beginPath();
    ctx.moveTo(colX[c], headY);
    ctx.lineTo(colX[c], rowStartY + rows.length * rowH);
    ctx.stroke();
  }

  // Notion "+ New page" footer row
  const footY = rowStartY + rows.length * rowH;
  ctx.fillStyle = '#9B9A97';
  ctx.font = '500 22px -apple-system, BlinkMacSystemFont, "IBM Plex Sans", sans-serif';
  ctx.fillText('+  New page', pad + 18, footY + (size - footY) / 2);

  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ============================================================================
// Solid Washi Paper CanvasTexture (Persimmon / Indigo / Moss)
// ============================================================================
function createSolidWashiTexture(baseHex: string, highlightHex: string, fiberAlpha = 0.08): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, highlightHex);
  grad.addColorStop(0.55, baseHex);
  grad.addColorStop(1, baseHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = ((i * 7919) % 1000) / 1000 * size;
    const y = ((i * 6271) % 1000) / 1000 * size;
    const len = 8 + ((i * 3571) % 24);
    const angle = ((i * 1997) % 628) / 100;
    ctx.strokeStyle =
      i % 2 === 0
        ? `rgba(255, 248, 238, ${fiberAlpha})`
        : `rgba(28, 22, 18, ${fiberAlpha * 0.7})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ============================================================================
// High-DPI Procedural Asanoha (Hemp-Leaf) Japanese Washi Chiyogami (1024x1024)
// ============================================================================
function createAsanohaWashiTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Warm cream washi ground
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#F8F2E7');
  bg.addColorStop(1, '#EFE5D5');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle washi fibers
  for (let i = 0; i < 600; i++) {
    const x = ((i * 7919) % 1000) / 1000 * size;
    const y = ((i * 6271) % 1000) / 1000 * size;
    const len = 10 + ((i * 3571) % 22);
    const angle = ((i * 1997) % 628) / 100;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 141, 62, 0.08)' : 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Geometric Asanoha star tiling in Persimmon, Indigo & Ochre-gold
  const R = 74;
  const dx = R * Math.sqrt(3);
  const dy = R * 1.5;

  const drawStar = (cx: number, cy: number, accentColor: string, altFill: string) => {
    const verts: [number, number][] = [];
    for (let k = 0; k < 6; k++) {
      const a = (Math.PI / 3) * k - Math.PI / 2;
      verts.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
    }

    // Soft alternating facet fills for tactile Japandi depth
    for (let k = 0; k < 6; k++) {
      const [x1, y1] = verts[k];
      const [x2, y2] = verts[(k + 1) % 6];
      const mx = (cx + x1 + x2) / 3;
      const my = (cy + y1 + y2) / 3;

      ctx.fillStyle = k % 2 === 0 ? altFill : 'rgba(255, 252, 246, 0.42)';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp outer hex & inner asanoha spokes
    ctx.strokeStyle = accentColor;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const [x1, y1] = verts[k];
      const [x2, y2] = verts[(k + 1) % 6];
      const mx = (cx + x1 + x2) / 3;
      const my = (cy + y1 + y2) / 3;
      ctx.moveTo(cx, cy);
      ctx.lineTo(x1, y1);
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.moveTo(x2, y2);
      ctx.lineTo(mx, my);
    }
    ctx.stroke();

    // Fine ochre center dot
    ctx.fillStyle = '#B08D3E';
    ctx.beginPath();
    ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
    ctx.fill();
  };

  for (let row = -1; row <= Math.ceil(size / dy) + 1; row++) {
    for (let col = -1; col <= Math.ceil(size / dx) + 1; col++) {
      const cx = col * dx + (row % 2 === 0 ? 0 : dx / 2);
      const cy = row * dy;
      const isIndigo = (row + col) % 3 === 0;
      const accent = isIndigo ? 'rgba(59, 77, 122, 0.52)' : 'rgba(192, 103, 60, 0.56)';
      const fill = isIndigo ? 'rgba(59, 77, 122, 0.085)' : 'rgba(192, 103, 60, 0.11)';
      drawStar(cx, cy, accent, fill);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export default function TableToCraneHero() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [progress, setProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [paper, setPaper] = useState<PaperId>('persimmon');
  const paperRef = useRef<PaperId>(paper);

  const handleSelectPaper = (next: PaperId) => {
    paperRef.current = next;
    setPaper(next);
    try {
      window.localStorage.setItem(PAPER_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const materialsRef = useRef<{
    frontPaperMat: THREE.MeshStandardMaterial;
    mMat: THREE.LineBasicMaterial;
    vMat: THREE.LineBasicMaterial;
    paperTextures: Record<PaperId, THREE.CanvasTexture>;
  } | null>(null);

  const stateRef = useRef({
    t: 0,
    targetT: 1,
    playing: false,
    reducedMotion: false,
    pointerX: 0,
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
  });

  // Instant paper swatch swap without resetting the fold!
  useEffect(() => {
    const mats = materialsRef.current;
    if (!mats) return;
    const preset = PAPERS.find((p) => p.id === paper) ?? PAPERS[0];
    mats.frontPaperMat.map = mats.paperTextures[paper];
    mats.frontPaperMat.needsUpdate = true;
    mats.mMat.color.set(preset.mountain);
    mats.vMat.color.set(preset.valley);
  }, [paper]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const resolvedPaper = resolveInitialPaper();
    paperRef.current = resolvedPaper;
    setPaper(resolvedPaper);

    const paramT = params.get('t');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    stateRef.current.reducedMotion = reducedMotion;

    if (paramT !== null && !Number.isNaN(Number(paramT))) {
      const clamped = clamp01(Number(paramT));
      stateRef.current.t = clamped;
      stateRef.current.targetT = clamped;
      stateRef.current.playing = false;
      setProgress(clamped);
      setIsPlaying(false);
    } else if (reducedMotion) {
      // Respect reduced motion: rest cleanly on the sculptural folded crane
      stateRef.current.t = 0.62;
      stateRef.current.targetT = 0.62;
      stateRef.current.playing = false;
      setProgress(0.62);
      setIsPlaying(false);
    } else {
      stateRef.current.t = 0;
      stateRef.current.targetT = 1;
      stateRef.current.playing = true;
      setProgress(0);
      setIsPlaying(true);
    }

    // 1. Pre-baked exact OrigamiSimulator single-sheet frames (0ms startup!)
    const solvedFrames = CRANE_SOLVED_FRAMES;
    const nodeCount = CRANE_NODE_COUNT;
    const faceCount = CRANE_FACES.length;
    const finalFrame = solvedFrames[solvedFrames.length - 1];

    // Compute pure wing-flap weights along the wing axis perpendicular to Head(-0.62,-0.78) -> Tail(+0.62,+0.78)
    // Wing axis unit vector ≈ (+0.78, -0.62) in model XZ space
    const wingWeight = new Float32Array(nodeCount);
    for (let i = 0; i < nodeCount; i++) {
      const x = finalFrame[i * 3];
      const z = finalFrame[i * 3 + 2];
      const wingProj = Math.abs(x * 0.78 - z * 0.62);
      const bodyProj = Math.abs(x * 0.62 + z * 0.78);
      // Only nodes extending along the two spread wings (not neck/beak/tail)
      if (wingProj > 0.24 && wingProj > bodyProj * 0.9) {
        wingWeight[i] = clamp01((wingProj - 0.24) / 0.72);
      }
    }

    // 2. Three.js Full-Viewport Cinematic Scene
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    camera.position.set(0, 0.06, 5.25);
    camera.lookAt(0, 0.04, 0);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    // Crisp architectural OrigamiSimulator-inspired lighting so every folded facet pops
    scene.add(new THREE.AmbientLight('#FFF9F0', 0.92));

    const keyLight = new THREE.DirectionalLight('#FFF6EA', 1.48);
    keyLight.position.set(4.2, 6.0, 5.2);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#DCE6F5', 0.64);
    fillLight.position.set(-5.0, 2.2, 3.4);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#F7D7BC', 0.56);
    rimLight.position.set(1.2, 4.5, -5.2);
    scene.add(rimLight);

    // 3. Single continuous unbroken sheet BufferGeometry (104 triangles, exact [0,1] UVs)
    const positions = new Float32Array(faceCount * 3 * 3);
    const uvs = new Float32Array(faceCount * 3 * 2);

    for (let i = 0; i < faceCount; i++) {
      const [a, b, c] = CRANE_FACES[i];
      const tri = [a, b, c];
      for (let j = 0; j < 3; j++) {
        const uv = CRANE_UVS[tri[j]];
        const uvIdx = (i * 3 + j) * 2;
        uvs[uvIdx] = uv[0];
        uvs[uvIdx + 1] = uv[1];
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    // Textures: crisp front Notion table + subtle underside Notion table imprint + 4 paper presets
    const frontTableTex = createNotionTableTexture(false);
    const undersideTableTex = createNotionTableTexture(true);
    const paperTextures: Record<PaperId, THREE.CanvasTexture> = {
      persimmon: createSolidWashiTexture('#C0673C', '#D67F54', 0.08),
      indigo: createSolidWashiTexture('#3B4D7A', '#4D6296', 0.07),
      moss: createSolidWashiTexture('#5E714C', '#73875F', 0.08),
      asanoha: createAsanohaWashiTexture(),
    };

    const initialPaper: PaperId = paperRef.current;
    const initialPreset = PAPERS.find((p) => p.id === initialPaper) ?? PAPERS[0];

    // Layer 1 (FrontSide): Crisp 2D Notion table that dissolves swiftly into the selected paper
    const tableMat = new THREE.MeshStandardMaterial({
      map: frontTableTex,
      emissive: '#FFFFFF',
      emissiveMap: frontTableTex,
      emissiveIntensity: 0.32,
      roughness: 0.85,
      metalness: 0.0,
      side: THREE.FrontSide,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Layer 2 (FrontSide): Selected outer crane paper (Persimmon / Indigo / Moss / Asanoha Washi)
    const frontPaperMat = new THREE.MeshStandardMaterial({
      map: paperTextures[initialPaper],
      roughness: 0.64,
      metalness: 0.02,
      side: THREE.FrontSide,
      flatShading: true,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    // Layer 3 (BackSide): Subtle, muted Notion table imprint on warm washi underside!
    const backPaperMat = new THREE.MeshStandardMaterial({
      map: undersideTableTex,
      roughness: 0.78,
      metalness: 0.0,
      side: THREE.BackSide,
      flatShading: true,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    const craneGroup = new THREE.Group();
    scene.add(craneGroup);

    const paperFrontMesh = new THREE.Mesh(geometry, frontPaperMat);
    const paperBackMesh = new THREE.Mesh(geometry, backPaperMat);
    const tableFrontMesh = new THREE.Mesh(geometry, tableMat);
    craneGroup.add(paperFrontMesh, paperBackMesh, tableFrontMesh);

    // 4. Real traditional crane crease lines overlay (64 mountain + 47 valley)
    const mPos = new Float32Array(CRANE_MOUNTAIN_EDGES.length * 6);
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const mMat = new THREE.LineBasicMaterial({
      color: initialPreset.mountain,
      transparent: true,
      opacity: 0,
    });
    const mountainLines = new THREE.LineSegments(mGeo, mMat);

    const vPos = new Float32Array(CRANE_VALLEY_EDGES.length * 6);
    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
    const vMat = new THREE.LineBasicMaterial({
      color: initialPreset.valley,
      transparent: true,
      opacity: 0,
    });
    const valleyLines = new THREE.LineSegments(vGeo, vMat);

    craneGroup.add(mountainLines, valleyLines);

    materialsRef.current = { frontPaperMat, mMat, vMat, paperTextures };

    // Grounded soft shadow oval (fades away as the crane lifts off into flight!)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    sgrad.addColorStop(0, 'rgba(28, 27, 25, 0.14)');
    sgrad.addColorStop(0.55, 'rgba(28, 27, 25, 0.045)');
    sgrad.addColorStop(1, 'rgba(28, 27, 25, 0)');
    sctx.fillStyle = sgrad;
    sctx.fillRect(0, 0, 256, 256);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    });
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.62), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0.08, -0.78, 0);
    scene.add(shadowPlane);

    const currentNodes = new Float32Array(nodeCount * 3);

    function updateScene(t: number) {
      // ======================================================================
      // 4-Act Confident Cinematic Choreography (~6.0s total)
      //   0.00 -> 0.14 (~0.85s): Fast decisive Notion table -> paper + creases
      //   0.14 -> 0.56 (~2.50s): Crisp single-sheet OrigamiSimulator fold (0 -> 100%)
      //   0.56 -> 0.72 (~1.00s): HERO PAUSE — poised sculptural crane center-stage!
      //   0.72 -> 0.81 (~0.55s): Decisive banked turn onto upper-right flight heading
      //   0.81 -> 1.00 (~1.15s): Wing-beats + accelerating glide up-right out of frame
      // ======================================================================
      const dissolve = rangeT(t, 0.10, 0.19);
      const creaseDraw = rangeT(t, 0.11, 0.20);
      const foldRaw = clamp01((t - 0.18) / (0.58 - 0.18));
      const foldProgress = easeInOutCubic(foldRaw);

      const pauseBreath = t >= 0.56 && t < 0.74
        ? Math.sin(((t - 0.56) / 0.18) * Math.PI) * 0.025
        : 0;

      const turn = rangeT(t, 0.72, 0.82);
      const fly = rangeT(t, 0.80, 1.0);
      const exitFade = 1 - rangeT(t, 0.94, 1.0);

      // 1. Interpolate exact OrigamiSimulator-solved single-sheet vertices
      const fIdx = foldProgress * (solvedFrames.length - 1);
      const f0 = Math.floor(fIdx);
      const f1 = Math.min(solvedFrames.length - 1, f0 + 1);
      const frac = fIdx - f0;
      const a0 = solvedFrames[f0];
      const a1 = solvedFrames[f1];

      // Graceful 2.5 wing-beats during fly-away on the single unbroken mesh
      const flapAmp = fly > 0
        ? Math.sin(fly * Math.PI * 5.0) * 0.24 * smoothstep(fly * 3.5)
        : 0;

      for (let i = 0; i < nodeCount; i++) {
        const i3 = i * 3;
        currentNodes[i3] = a0[i3] + (a1[i3] - a0[i3]) * frac;
        currentNodes[i3 + 1] =
          a0[i3 + 1] + (a1[i3 + 1] - a0[i3 + 1]) * frac + wingWeight[i] * flapAmp;
        currentNodes[i3 + 2] = a0[i3 + 2] + (a1[i3 + 2] - a0[i3 + 2]) * frac;
      }

      // Update triangle mesh positions
      const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
      const arr = posAttr.array as Float32Array;
      for (let i = 0; i < faceCount; i++) {
        const [fa, fb, fc] = CRANE_FACES[i];
        const tri = [fa, fb, fc];
        for (let j = 0; j < 3; j++) {
          const ni = tri[j] * 3;
          const idx = (i * 3 + j) * 3;
          arr[idx] = currentNodes[ni];
          arr[idx + 1] = currentNodes[ni + 1];
          arr[idx + 2] = currentNodes[ni + 2];
        }
      }
      posAttr.needsUpdate = true;
      geometry.computeVertexNormals();

      // Update mountain & valley crease overlays
      const mArr = (mGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < CRANE_MOUNTAIN_EDGES.length; i++) {
        const [u, v] = CRANE_MOUNTAIN_EDGES[i];
        mArr[i * 6] = currentNodes[u * 3];
        mArr[i * 6 + 1] = currentNodes[u * 3 + 1] + 0.0025;
        mArr[i * 6 + 2] = currentNodes[u * 3 + 2];
        mArr[i * 6 + 3] = currentNodes[v * 3];
        mArr[i * 6 + 4] = currentNodes[v * 3 + 1] + 0.0025;
        mArr[i * 6 + 5] = currentNodes[v * 3 + 2];
      }
      mGeo.getAttribute('position').needsUpdate = true;

      const vArr = (vGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < CRANE_VALLEY_EDGES.length; i++) {
        const [u, v] = CRANE_VALLEY_EDGES[i];
        vArr[i * 6] = currentNodes[u * 3];
        vArr[i * 6 + 1] = currentNodes[u * 3 + 1] + 0.0025;
        vArr[i * 6 + 2] = currentNodes[u * 3 + 2];
        vArr[i * 6 + 3] = currentNodes[v * 3];
        vArr[i * 6 + 4] = currentNodes[v * 3 + 1] + 0.0025;
        vArr[i * 6 + 5] = currentNodes[v * 3 + 2];
      }
      vGeo.getAttribute('position').needsUpdate = true;

      // 2. Materials: swift table dissolve + crisp crease lines + exit fade
      tableMat.opacity = (1 - dissolve) * exitFade;
      tableFrontMesh.visible = tableMat.opacity > 0.01;
      frontPaperMat.opacity = exitFade;
      backPaperMat.opacity = exitFade;

      const creaseFadeOut = 1 - smoothstep((t - 0.16) / 0.24);
      const creaseStrength = creaseDraw * lerp(0.03, 1.0, creaseFadeOut) * exitFade;
      mMat.opacity = creaseStrength * 0.22;
      vMat.opacity = creaseStrength * 0.26;

      // 3. Dramatic 3/4 Crane Orientation -> Hero Pause -> Decisive Banked Turn -> Fly Away!
      // Model space at 100% fold:
      //   Beak points along (-0.62, 0, -0.78); Tail along (+0.62, 0, +0.78); Back/Neck/Tail rise in +Y!
      //   So rotY = +1.72 rad places the crane in an iconic 3/4 hero profile (beak & raised neck
      //   facing right-and-slightly-toward-viewer, tail raised on left, wings spread wide!).
      //   Then during Turn (0.72 -> 0.82), rotY pivots decisively to +2.42 rad (aimed straight
      //   toward the upper-right horizon!) while banking rotZ = +0.26, rotX = +0.18!
      const tiltStage = rangeT(t, 0.08, 0.22);
      const orbitStage = rangeT(t, 0.16, 0.56);

      const baseRotX =
        lerp(Math.PI / 2, 1.12, tiltStage) * (1 - orbitStage) +
        lerp(0.30, 0.20, turn) * orbitStage;

      // Turn head/beak smoothly across the front (+1.72 -> +3.78) so it faces SCREEN-RIGHT (+X)
      // in an iconic slight 3/4 profile (tilted ~18 deg toward viewer) — never showing its rear!
      const baseRotY =
        lerp(0, 0.35, tiltStage) * (1 - orbitStage) +
        lerp(1.72, 3.78, turn) * orbitStage +
        fly * 0.10;

      const baseRotZ = lerp(0, 0.02, orbitStage) + turn * 0.12 + fly * 0.08;

      craneGroup.rotation.order = 'YXZ';
      craneGroup.rotation.x = baseRotX + stateRef.current.smoothPointerY * 0.15;
      craneGroup.rotation.y = baseRotY + stateRef.current.smoothPointerX * 0.24;
      craneGroup.rotation.z = baseRotZ;

      // Refined Japandi scale (40% smaller for generous architectural breathing room)
      const scaleVal = lerp(0.57, 0.97, foldProgress) * lerp(1.0, 0.82, fly);
      craneGroup.scale.setScalar(scaleVal);

      // Position: centered cleanly above bottom dock during fold & hero pause,
      // then accelerating smoothly up-right across the entire 100vw viewport!
      const baseX = lerp(0.14, 0.06, foldProgress);
      const baseY = lerp(0.18, 0.08, foldProgress) + pauseBreath;

      const flyAccel = fly * fly;
      const flyX = turn * 0.18 + fly * 0.75 + flyAccel * 3.85;
      const flyY =
        turn * 0.05 +
        fly * 0.26 +
        flyAccel * 0.65 +
        (fly > 0 ? Math.sin(fly * Math.PI * 5.0) * 0.04 : 0);
      const flyZ = -flyAccel * 0.35;

      craneGroup.position.set(baseX + flyX, baseY + flyY, flyZ);

      // Grounded shadow fades out cleanly as the crane turns & lifts off
      shadowMat.opacity = lerp(0.52, 0.72, foldProgress) * (1 - smoothstep(turn * 0.6 + fly * 2.2));
      const sScale = lerp(1.0, 0.82, foldProgress) * (1 + fly * 0.4);
      shadowPlane.scale.set(sScale, sScale, 1);
      shadowPlane.position.x = baseX + flyX * 0.3;
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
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
    let startDelay = stateRef.current.playing ? 0.3 : 0;
    let uiSyncAccum = 0;

    updateScene(stateRef.current.t);
    renderer.render(scene, camera);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      s.smoothPointerX += (s.pointerX - s.smoothPointerX) * Math.min(1, dt * 6.0);
      s.smoothPointerY += (s.pointerY - s.smoothPointerY) * Math.min(1, dt * 6.0);

      if (s.playing) {
        if (startDelay > 0) {
          startDelay = Math.max(0, startDelay - dt);
        } else {
          // Confident ~6.0s total arc (0 -> 1)
          const speed = 1 / 6.0;
          const delta = s.targetT - s.t;
          if (Math.abs(delta) <= speed * dt) {
            s.t = s.targetT;
            s.playing = false;
            setIsPlaying(false);
            setProgress(s.t);
          } else {
            s.t += Math.sign(delta) * speed * dt;
            uiSyncAccum += dt;
            if (uiSyncAccum >= 0.03) {
              uiSyncAccum = 0;
              setProgress(s.t);
            }
          }
        }
      }

      updateScene(s.t);
      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      materialsRef.current = null;
      geometry.dispose();
      mGeo.dispose();
      vGeo.dispose();
      tableMat.dispose();
      frontPaperMat.dispose();
      backPaperMat.dispose();
      mMat.dispose();
      vMat.dispose();
      frontTableTex.dispose();
      undersideTableTex.dispose();
      Object.values(paperTextures).forEach((tx) => tx.dispose());
      shadowTex.dispose();
      shadowMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handlePrimaryAction = () => {
    const s = stateRef.current;
    if (s.t >= 0.95) {
      s.t = 0;
      s.targetT = 1;
      setProgress(0);
      if (s.reducedMotion) {
        s.playing = false;
        setIsPlaying(false);
      } else {
        s.playing = true;
        setIsPlaying(true);
      }
      return;
    }
    const shouldFold = s.t < 0.56;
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
    progress >= 0.95
      ? 'Replay'
      : progress < 0.56
        ? isPlaying
          ? 'Folding…'
          : 'Fold'
        : isPlaying
          ? 'Flying…'
          : 'Unfold';

  const activePaperPreset = PAPERS.find((p) => p.id === paper) ?? PAPERS[0];

  return (
    <div
      className="cinema-stage"
      style={
        {
          '--hero-accent': activePaperPreset.accent,
          '--hero-accent-hover': activePaperPreset.accentHover,
          '--hero-accent-tint': activePaperPreset.accentTint,
        } as React.CSSProperties
      }
    >
      <div
        className="cinema-canvas"
        ref={mountRef}
        role="img"
        aria-label={`Full-screen single-sheet origami crane animation: ${activeStage.label} (${pct}%)`}
      />

      {/* Always-visible 4-swatch Paper Selector pinned top-right */}
      <div className="paper-picker" role="group" aria-label="Origami paper finish">
        <span className="paper-picker__label">Paper</span>
        <div className="paper-picker__swatches">
          {PAPERS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`paper-swatch ${paper === p.id ? 'is-active' : ''}`}
              onClick={() => handleSelectPaper(p.id)}
              aria-pressed={paper === p.id}
              title={p.label}
              aria-label={`${p.label} paper`}
            >
              <span className="paper-swatch__dot" style={{ background: p.swatch }} />
              <span className="paper-swatch__name">{p.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Always-visible translucent floating control dock */}
      <div className="control-dock">
        <div className="control-dock__top">
          <button
            type="button"
            className="dock-btn"
            onClick={handlePrimaryAction}
            aria-label={progress >= 0.95 ? 'Replay full origami animation' : 'Toggle fold animation'}
          >
            {buttonLabel}
          </button>

          <label className="dock-scrubber" aria-label="Origami timeline progress">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={pct}
              onChange={handleScrub}
            />
          </label>

          <span className="dock-pct" aria-live="polite">
            {pct}%
          </span>
        </div>

        <div className="dock-stages" role="group" aria-label="Origami story stages">
          {STAGES.map((stage, idx) => (
            <button
              key={stage.id}
              type="button"
              className={`dock-pill ${idx === activeStageIndex ? 'is-active' : ''}`}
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
