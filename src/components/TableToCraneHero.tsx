import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  CRANE_CREASES,
  CRANE_EDGES,
  CRANE_FACES,
  CRANE_NODES,
  CRANE_UVS,
} from '../data/craneCreasePattern';
import { OrigamiSolver } from '../lib/origamiSolver';

const STAGES = [
  { id: '01', label: '01 · Data Table', target: 0 },
  { id: '02', label: '02 · Crease Lines', target: 0.24 },
  { id: '03', label: '03 · Folding', target: 0.56 },
  { id: '04', label: '04 · Take Flight', target: 0.82 },
] as const;

function getStageIndex(t: number): number {
  if (t < 0.14) return 0;
  if (t < 0.3) return 1;
  if (t < 0.8) return 2;
  return 3;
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

// ============================================================================
// High-DPI Notion Data Table CanvasTexture (1024x1024)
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

  // Table icon
  ctx.fillStyle = '#66615B';
  for (let i = 0; i < 3; i++) {
    ctx.fillRect(pad, 45 + i * 10, 26, 3.5);
  }

  ctx.fillStyle = '#1C1B19';
  ctx.font = '600 30px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Operations Hub · Table View', pad + 40, 58);

  // Record count badge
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
// Persimmon Terracotta Washi Paper Texture
// ============================================================================
function createWashiPaperTexture(topHex: string, midHex: string, botHex: string): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, topHex);
  grad.addColorStop(0.5, midHex);
  grad.addColorStop(1, botHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle fibrous washi grain
  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1100; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 8 + rand() * 28;
    const angle = rand() * Math.PI * 2;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 240, 228, 0.14)' : 'rgba(104, 42, 18, 0.09)';
    ctx.lineWidth = 0.7 + rand() * 0.9;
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
    pointerX: 0,
    pointerY: 0,
    smoothPointerX: 0,
    smoothPointerY: 0,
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

    // 1. Precompute OrigamiSimulator's exact single-sheet crane trajectory (72 solved frames)
    const solver = new OrigamiSolver(CRANE_NODES, CRANE_FACES, CRANE_EDGES, CRANE_CREASES);
    const solvedFrames = solver.precomputeTrajectory(72, 0.96, 55);
    const nodeCount = CRANE_NODES.length;
    const faceCount = CRANE_FACES.length;

    // Identify outer wingtip nodes in the folded crane (highest |x| or |z| along wing span)
    // so during Act 4 (Take Flight) the single unbroken mesh gently flaps its wings!
    const finalFrame = solvedFrames[solvedFrames.length - 1];
    const wingWeight = new Float32Array(nodeCount);
    // In OrigamiSimulator's traditionalCrane.svg, the two wings extend along one diagonal (+x,-z) & (-x,+z)
    // while neck & tail extend along the perpendicular diagonal (+x,+z) & (-x,-z).
    // Let's measure each node's wing-axis projection in the solved crane:
    for (let i = 0; i < nodeCount; i++) {
      const fx = finalFrame[i * 3];
      const fz = finalFrame[i * 3 + 2];
      // Wing axis is roughly (fx - fz) / sqrt(2)
      const wingDist = Math.abs(fx - fz) * Math.SQRT1_2;
      if (wingDist > 0.22) {
        wingWeight[i] = clamp01((wingDist - 0.22) / 0.72);
      }
    }

    // 2. Three.js Full-Viewport Scene
    const scene = new THREE.Scene();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 60);
    camera.position.set(0, 0.06, 5.15);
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
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // Warm Japandi studio lighting
    const ambient = new THREE.AmbientLight('#FFFDF9', 1.45);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight('#FFF6EA', 1.55);
    keyLight.position.set(3.0, 4.2, 4.5);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight('#FFEFE0', 1.05);
    fillLight.position.set(-3.8, 2.4, 3.2);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#F4CAA8', 0.85);
    rimLight.position.set(0.4, 2.6, -4.0);
    scene.add(rimLight);

    // 3. Single unbroken BufferGeometry (104 faces x 3 vertices = 312 vertices, flat-shaded)
    const positions = new Float32Array(faceCount * 9);
    const uvs = new Float32Array(faceCount * 6);
    for (let i = 0; i < faceCount; i++) {
      const [a, b, c] = CRANE_FACES[i];
      const tri = [a, b, c];
      for (let j = 0; j < 3; j++) {
        uvs[(i * 3 + j) * 2] = CRANE_UVS[tri[j]][0];
        uvs[(i * 3 + j) * 2 + 1] = CRANE_UVS[tri[j]][1];
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));

    const tableTex = createNotionTableTexture();
    const frontPaperTex = createWashiPaperTexture('#E39A72', '#CF764B', '#C0623A');
    const backPaperTex = createWashiPaperTexture('#C87145', '#B55B34', '#9A4624');

    // Layer 1 (FrontSide): Crisp Notion Data Table (fades out during Act 2 dissolve)
    const tableMat = new THREE.MeshStandardMaterial({
      map: tableTex,
      color: new THREE.Color('#FFFFFF'),
      toneMapped: false,
      roughness: 0.92,
      metalness: 0.0,
      side: THREE.FrontSide,
      flatShading: true,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    // Layer 2 (FrontSide): Warm Persimmon Terracotta washi paper (dissolves in during Act 2)
    const frontPaperMat = new THREE.MeshStandardMaterial({
      map: frontPaperTex,
      roughness: 0.74,
      metalness: 0.02,
      side: THREE.FrontSide,
      flatShading: true,
      transparent: true,
      opacity: 1,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });

    // Layer 3 (BackSide): Slightly deeper warm terracotta reverse paper for rich origami contrast
    const backPaperMat = new THREE.MeshStandardMaterial({
      map: backPaperTex,
      roughness: 0.76,
      metalness: 0.02,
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

    // 4. Real traditional crane crease lines overlay (mountain & valley fold creases only)
    const mountainCreases: [number, number][] = [];
    const valleyCreases: [number, number][] = [];
    for (const [e0, e1, , , , , targetTheta, type] of CRANE_CREASES) {
      if (type === 1 && Math.abs(targetTheta) > 0.01) {
        if (targetTheta > 0) mountainCreases.push([e0, e1]);
        else valleyCreases.push([e0, e1]);
      }
    }

    const mPos = new Float32Array(mountainCreases.length * 6);
    const mGeo = new THREE.BufferGeometry();
    mGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const mMat = new THREE.LineBasicMaterial({
      color: '#6E2E17',
      transparent: true,
      opacity: 0,
    });
    const mountainLines = new THREE.LineSegments(mGeo, mMat);

    const vPos = new Float32Array(valleyCreases.length * 6);
    const vGeo = new THREE.BufferGeometry();
    vGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
    const vMat = new THREE.LineBasicMaterial({
      color: '#F5D6BE',
      transparent: true,
      opacity: 0,
    });
    const valleyLines = new THREE.LineSegments(vGeo, vMat);

    craneGroup.add(mountainLines, valleyLines);

    // Grounded soft shadow oval (fades away as the crane lifts off into flight!)
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const sctx = shadowCanvas.getContext('2d')!;
    const sgrad = sctx.createRadialGradient(128, 128, 10, 128, 128, 120);
    sgrad.addColorStop(0, 'rgba(28, 27, 25, 0.12)');
    sgrad.addColorStop(0.6, 'rgba(28, 27, 25, 0.04)');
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
    const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.1), shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.set(0.15, -1.24, 0);
    scene.add(shadowPlane);

    // Scratch buffer for interpolated node positions
    const currentNodes = new Float32Array(nodeCount * 3);

    function updateScene(t: number) {
      // Act 1 (0.00 -> 0.14): Flat Data Table
      // Act 2 (0.14 -> 0.30): Dissolve table -> Persimmon paper + draw crease lines
      // Act 3 (0.30 -> 0.80): Single-sheet OrigamiSimulator fold (0% -> 96%)
      // Act 4 (0.80 -> 1.00): Bank, flap wings, and glide gracefully up-right out of frame

      const dissolve = rangeT(t, 0.14, 0.28);
      const creaseDraw = rangeT(t, 0.16, 0.29);
      const foldProgress = rangeT(t, 0.3, 0.8);
      const flight = rangeT(t, 0.8, 1.0);
      const exitFade = 1 - rangeT(t, 0.93, 1.0);

      // 1. Interpolate solved single-sheet node positions
      const fIdx = foldProgress * (solvedFrames.length - 1);
      const f0 = Math.floor(fIdx);
      const f1 = Math.min(solvedFrames.length - 1, f0 + 1);
      const frac = fIdx - f0;
      const a0 = solvedFrames[f0];
      const a1 = solvedFrames[f1];

      // Gentle rhythmic wing flap during Act 4 (Take Flight) on the single unbroken sheet!
      const flapAmp = flight > 0 ? Math.sin(flight * Math.PI * 5.0) * 0.18 * smoothstep(flight * 4) : 0;

      for (let i = 0; i < nodeCount; i++) {
        const i3 = i * 3;
        currentNodes[i3] = a0[i3] + (a1[i3] - a0[i3]) * frac;
        currentNodes[i3 + 1] = a0[i3 + 1] + (a1[i3 + 1] - a0[i3 + 1]) * frac + wingWeight[i] * flapAmp;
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

      // Update crease line overlays
      const mArr = (mGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < mountainCreases.length; i++) {
        const [u, v] = mountainCreases[i];
        mArr[i * 6] = currentNodes[u * 3];
        mArr[i * 6 + 1] = currentNodes[u * 3 + 1] + 0.003;
        mArr[i * 6 + 2] = currentNodes[u * 3 + 2];
        mArr[i * 6 + 3] = currentNodes[v * 3];
        mArr[i * 6 + 4] = currentNodes[v * 3 + 1] + 0.003;
        mArr[i * 6 + 5] = currentNodes[v * 3 + 2];
      }
      mGeo.getAttribute('position').needsUpdate = true;

      const vArr = (vGeo.getAttribute('position') as THREE.BufferAttribute).array as Float32Array;
      for (let i = 0; i < valleyCreases.length; i++) {
        const [u, v] = valleyCreases[i];
        vArr[i * 6] = currentNodes[u * 3];
        vArr[i * 6 + 1] = currentNodes[u * 3 + 1] + 0.003;
        vArr[i * 6 + 2] = currentNodes[u * 3 + 2];
        vArr[i * 6 + 3] = currentNodes[v * 3];
        vArr[i * 6 + 4] = currentNodes[v * 3 + 1] + 0.003;
        vArr[i * 6 + 5] = currentNodes[v * 3 + 2];
      }
      vGeo.getAttribute('position').needsUpdate = true;

      // 2. Materials: Table -> Persimmon dissolve + Crease lines + Exit fade
      tableMat.opacity = (1 - dissolve) * exitFade;
      tableFrontMesh.visible = tableMat.opacity > 0.01;
      frontPaperMat.opacity = exitFade;
      backPaperMat.opacity = exitFade;

      // Crease lines appear sharply during Act 2, then soften subtly as 3D paper shading takes over
      const creaseStrength = creaseDraw * lerp(1.0, 0.34, foldProgress) * exitFade;
      mMat.opacity = creaseStrength * 0.62;
      vMat.opacity = creaseStrength * 0.72;

      // 3. Cinematic framing, orientation & flight arc across the full viewport!
      // At t = 0: XZ mesh rotated +PI/2 around X stands upright facing +Z (crisp flat Notion table!)
      // During Act 2 -> Act 3: tilts gently into 3/4 origami viewing angle so you see the sheet fold
      //   in 3D just like OrigamiSimulator's crane.gif!
      // At t = 0.80 (fully folded): crane is centered, side-3/4 profile facing right, wings spread!
      // During Act 4 (0.80 -> 1.00): banks gracefully and glides upward & right out of the viewport!
      const tiltToTable3D = rangeT(t, 0.18, 0.34);
      const orbitToCrane = rangeT(t, 0.34, 0.8);

      // Base rotation:
      //   t=0.00: rotX = +PI/2 (flat upright facing camera), rotY = 0, rotZ = 0
      //   t=0.28: rotX = +1.08 (gentle tilted table showing crease lines in perspective), rotY = -0.18
      //   t=0.80: rotX = +0.34 (classic crane 3/4 profile), rotY = -0.82 (facing right!), rotZ = 0.04
      //   t=1.00: banks slightly into climb (rotZ = +0.26, rotX = +0.22, rotY = -0.68)
      const rotX =
        lerp(Math.PI / 2, 1.08, tiltToTable3D) * (1 - orbitToCrane) +
        lerp(0.28, 0.16, flight) * orbitToCrane;
      const rotY =
        lerp(0, -0.26, tiltToTable3D) * (1 - orbitToCrane) +
        lerp(-2.48, -2.34, flight) * orbitToCrane;
      const rotZ = lerp(0, 0.04, orbitToCrane) + flight * 0.22;

      craneGroup.rotation.order = 'YXZ';
      craneGroup.rotation.x = rotX + stateRef.current.smoothPointerY * 0.16;
      craneGroup.rotation.y = rotY + stateRef.current.smoothPointerX * 0.26;
      craneGroup.rotation.z = rotZ;

      // Scale smoothly so both the flat sheet and the sculptural folded crane command the full screen
      const scaleVal = lerp(0.96, 1.56, foldProgress) * lerp(1.0, 0.84, flight);
      craneGroup.scale.setScalar(scaleVal);

      // Position: centered cleanly above the bottom dock, then sweeping up-right in Act 4!
      const baseX = lerp(0.16, 0.08, foldProgress);
      const baseY = lerp(0.18, 0.12, foldProgress);
      const flightCurve = flight * flight; // graceful accelerating glide!
      const flyX = flightCurve * 3.8;
      const flyY = flight * 0.45 + flightCurve * 1.65 + (flight > 0 ? Math.sin(flight * Math.PI * 5.0) * 0.04 : 0);
      const flyZ = -flightCurve * 1.2;

      craneGroup.position.set(baseX + flyX, baseY + flyY, flyZ);

      // Grounded shadow fades away as the crane lifts off
      shadowMat.opacity = lerp(0.55, 0.72, foldProgress) * (1 - smoothstep(flight * 2.4));
      const sScale = lerp(1.0, 0.78, foldProgress) * (1 + flight * 0.4);
      shadowPlane.scale.set(sScale, sScale, 1);
      shadowPlane.position.x = baseX + flyX * 0.35;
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
    let startDelay = stateRef.current.playing ? 0.5 : 0;
    let uiSyncAccum = 0;

    updateScene(stateRef.current.t);
    renderer.render(scene, camera);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const s = stateRef.current;
      s.smoothPointerX += (s.pointerX - s.smoothPointerX) * Math.min(1, dt * 5.5);
      s.smoothPointerY += (s.pointerY - s.smoothPointerY) * Math.min(1, dt * 5.5);

      if (s.playing) {
        if (startDelay > 0) {
          startDelay = Math.max(0, startDelay - dt);
        } else {
          // ~10.5 seconds for the full 4-act cinematic sequence
          const speed = 0.095;
          const delta = s.targetT - s.t;
          if (Math.abs(delta) <= speed * dt) {
            s.t = s.targetT;
            s.playing = false;
            setIsPlaying(false);
            setProgress(s.t);
          } else {
            s.t += Math.sign(delta) * speed * dt;
            uiSyncAccum += dt;
            if (uiSyncAccum >= 0.035) {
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
      geometry.dispose();
      mGeo.dispose();
      vGeo.dispose();
      tableMat.dispose();
      frontPaperMat.dispose();
      backPaperMat.dispose();
      mMat.dispose();
      vMat.dispose();
      tableTex.dispose();
      frontPaperTex.dispose();
      backPaperTex.dispose();
      shadowTex.dispose();
      shadowMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handlePrimaryAction = () => {
    const s = stateRef.current;
    s.manualOverride = false;
    if (s.t >= 0.95) {
      // Replay from 0 -> 1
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
  const buttonLabel =
    progress >= 0.95
      ? 'Replay'
      : progress < 0.5
        ? isPlaying
          ? 'Folding…'
          : 'Fold'
        : isPlaying
          ? 'Flying…'
          : 'Unfold';

  return (
    <div className="cinema-stage">
      <div
        className="cinema-canvas"
        ref={mountRef}
        role="img"
        aria-label={`Full-screen single-sheet origami crane animation: ${activeStage.label} (${pct}%)`}
      />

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
