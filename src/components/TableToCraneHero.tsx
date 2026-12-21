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

type PaperId = 'persimmon' | 'indigo' | 'moss' | 'sakura';

interface PaperPreset {
  id: PaperId;
  label: string;
  swatch: string;
  mountain: string;
  valley: string;
  accent: string;
  accentHover: string;
  accentTint: string;
  undersideBg: string;
  undersideInk: string;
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
    undersideBg: '#F2D8CA',
    undersideInk: '#8A4021',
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
    undersideBg: '#DCE4EE',
    undersideInk: '#293961',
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
    undersideBg: '#DDE6DA',
    undersideInk: '#3D4E31',
  },
  {
    id: 'sakura',
    label: 'Sakura',
    swatch: 'radial-gradient(circle at 38% 36%, #FCEAE8 0 24%, #B8342A 26% 100%)',
    mountain: '#8F231C',
    valley: '#FAD7D3',
    accent: '#B8342A',
    accentHover: '#92251D',
    accentTint: '#FCECEB',
    undersideBg: '#F6DFDC',
    undersideInk: '#8C2820',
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
function createNotionTableTexture(
  underside?: { bg: string; ink: string }
): THREE.CanvasTexture {
  const subtleUnderside = Boolean(underside);
  const toneInk = underside?.ink ?? '#37352F';
  const size = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = underside ? underside.bg : '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  if (subtleUnderside) {
    for (let i = 0; i < 480; i++) {
      const fx = (((i * 7919) % 1000) / 1000) * size;
      const fy = (((i * 6271) % 1000) / 1000) * size;
      const len = 10 + ((i * 3571) % 24);
      const ang = ((i * 1997) % 628) / 100;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.35)' : `${toneInk}14`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(ang) * len, fy + Math.sin(ang) * len);
      ctx.stroke();
    }
  }

  ctx.save();
  if (subtleUnderside) {
    ctx.globalAlpha = 0.24;
  }

  const pad = 48;
  const innerW = size - pad * 2;

  // Crisp subtle Notion page border
  ctx.strokeStyle = '#E0DFDC';
  ctx.lineWidth = 5;
  ctx.strokeRect(2.5, 2.5, size - 5, size - 5);

  // 1. Notion Page Title Bar (Icon + Bold "Operations Hub")
  ctx.fillStyle = subtleUnderside ? toneInk : '#37352F';
  roundRect(ctx, pad, 52, 42, 42, 8);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(pad + 9, 63, 24, 3.5);
  ctx.fillRect(pad + 9, 71, 24, 3.5);
  ctx.fillRect(pad + 9, 79, 17, 3.5);

  ctx.fillStyle = subtleUnderside ? toneInk : '#37352F';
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
  ctx.fillStyle = subtleUnderside ? `${toneInk}12` : '#F7F6F3';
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
      ctx.fillStyle = subtleUnderside ? `${toneInk}08` : '#FBFAF8';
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

    ctx.fillStyle = subtleUnderside ? toneInk : '#37352F';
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
// High-DPI Traditional Japanese Red Cherry Blossom (Sakura) Chiyogami (1024x1024)
// ============================================================================
function createSakuraWashiTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich traditional vermilion / crimson chiyogami paper ground
  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, '#C73D31');
  bg.addColorStop(0.55, '#B8342A');
  bg.addColorStop(1, '#A42B22');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Subtle kozo washi fibers + delicate gold dust flecks
  for (let i = 0; i < 620; i++) {
    const x = (((i * 7919) % 1000) / 1000) * size;
    const y = (((i * 6271) % 1000) / 1000) * size;
    const len = 9 + ((i * 3571) % 24);
    const angle = ((i * 1997) % 628) / 100;
    ctx.strokeStyle =
      i % 3 === 0 ? 'rgba(255, 240, 232, 0.08)' : 'rgba(92, 16, 12, 0.09)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  // Soft gold-leaf micro-flecks (traditional sunago)
  for (let i = 0; i < 110; i++) {
    const gx = (((i * 5381 + 193) % 1000) / 1000) * size;
    const gy = (((i * 3917 + 419) % 1000) / 1000) * size;
    const r = 1.1 + ((i * 13) % 18) / 10;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(232, 195, 116, 0.36)' : 'rgba(252, 234, 226, 0.24)';
    ctx.beginPath();
    ctx.arc(gx, gy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Helper: draw one delicate 5-petal sakura blossom with authentic notched tips & golden stamens
  const drawBlossom = (cx: number, cy: number, radius: number, rot: number, blushTint: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    for (let p = 0; p < 5; p++) {
      ctx.save();
      ctx.rotate((p * Math.PI * 2) / 5);

      const pGrad = ctx.createRadialGradient(0, -radius * 0.2, 2, 0, -radius * 0.55, radius * 0.9);
      pGrad.addColorStop(0, '#F3B4AE');
      pGrad.addColorStop(0.45, blushTint);
      pGrad.addColorStop(1, '#FFF9F6');

      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.08);
      ctx.bezierCurveTo(
        -radius * 0.44,
        -radius * 0.38,
        -radius * 0.46,
        -radius * 0.92,
        -radius * 0.10,
        -radius * 1.0
      );
      // Iconic sakura petal notch at tip
      ctx.lineTo(0, -radius * 0.84);
      ctx.lineTo(radius * 0.10, -radius * 1.0);
      ctx.bezierCurveTo(
        radius * 0.46,
        -radius * 0.92,
        radius * 0.44,
        -radius * 0.38,
        0,
        -radius * 0.08
      );
      ctx.closePath();
      ctx.fill();

      // Whisper-fine warm outline for crispness on folded facets
      ctx.strokeStyle = 'rgba(138, 34, 28, 0.22)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.restore();
    }

    // Golden stamens & delicate crimson center
    for (let s = 0; s < 10; s++) {
      const a = (s * Math.PI * 2) / 10 + 0.18;
      const sr = radius * (s % 2 === 0 ? 0.34 : 0.26);
      ctx.strokeStyle = 'rgba(232, 195, 116, 0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * sr, Math.sin(a) * sr);
      ctx.stroke();

      ctx.fillStyle = '#F2CE7E';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * sr, Math.sin(a) * sr, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#A82A22';
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.09, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  // Helper: draw a drifting single sakura petal
  const drawPetal = (cx: number, cy: number, len: number, rot: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.fillStyle = '#FDEAE6';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-len * 0.42, -len * 0.35, -len * 0.4, -len * 0.9, -len * 0.08, -len);
    ctx.lineTo(0, -len * 0.84);
    ctx.lineTo(len * 0.08, -len);
    ctx.bezierCurveTo(len * 0.4, -len * 0.9, len * 0.42, -len * 0.35, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  // Curated Japandi scatter of blossoms (refined density, balanced across the whole square sheet!)
  const blossoms: [number, number, number, number, string][] = [
    [130, 140, 44, 0.2, '#FDECE8'],
    [225, 95, 28, 1.1, '#FADCD7'],
    [390, 180, 40, 0.7, '#FFF3F0'],
    [560, 110, 48, 0.3, '#FDE8E3'],
    [760, 165, 34, 1.4, '#FADCD7'],
    [910, 125, 44, 0.5, '#FFF3F0'],
    [95, 340, 32, 0.9, '#FADCD7'],
    [270, 315, 50, 0.1, '#FFF3F0'],
    [480, 355, 36, 1.2, '#FDE8E3'],
    [685, 310, 46, 0.4, '#FFF3F0'],
    [875, 360, 34, 1.0, '#FADCD7'],
    [165, 535, 46, 0.6, '#FDE8E3'],
    [375, 515, 32, 1.5, '#FFF3F0'],
    [585, 545, 52, 0.25, '#FDECE8'],
    [790, 500, 38, 0.85, '#FADCD7'],
    [945, 575, 42, 0.35, '#FFF3F0'],
    [110, 735, 38, 1.1, '#FFF3F0'],
    [295, 705, 46, 0.45, '#FDE8E3'],
    [495, 755, 34, 0.95, '#FADCD7'],
    [705, 710, 48, 0.15, '#FFF3F0'],
    [890, 760, 36, 1.3, '#FDE8E3'],
    [185, 915, 44, 0.3, '#FDECE8'],
    [410, 920, 38, 0.8, '#FFF3F0'],
    [630, 900, 42, 1.2, '#FADCD7'],
    [845, 935, 46, 0.5, '#FFF3F0'],
  ];

  for (const [bx, by, br, rot, tint] of blossoms) {
    drawBlossom(bx, by, br, rot, tint);
  }

  // Drifting loose petals for airy movement
  const petals: [number, number, number, number][] = [
    [310, 145, 22, 0.6],
    [665, 195, 20, 2.1],
    [190, 420, 24, 1.2],
    [575, 425, 19, 2.7],
    [835, 440, 22, 0.4],
    [255, 620, 21, 1.9],
    [475, 635, 23, 0.8],
    [775, 625, 20, 2.4],
    [360, 825, 22, 1.4],
    [600, 820, 19, 0.3],
    [800, 855, 24, 2.0],
    [100, 865, 20, 1.1],
  ];
  for (const [px, py, plen, prot] of petals) {
    drawPetal(px, py, plen, prot);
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
    backPaperMat: THREE.MeshStandardMaterial;
    mMat: THREE.LineBasicMaterial;
    vMat: THREE.LineBasicMaterial;
    paperTextures: Record<PaperId, THREE.CanvasTexture>;
    undersideTextures: Record<PaperId, THREE.CanvasTexture>;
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
    steerDirX: 1, // +1 = screen-right (default), -1 = screen-left when user steers left
    steerPitchY: 0.35, // upward lift bias steered by vertical pointer
  });

  // Instant paper swatch swap without resetting the fold!
  useEffect(() => {
    const mats = materialsRef.current;
    if (!mats) return;
    const preset = PAPERS.find((p) => p.id === paper) ?? PAPERS[0];
    mats.frontPaperMat.map = mats.paperTextures[paper];
    mats.frontPaperMat.needsUpdate = true;
    mats.backPaperMat.map = mats.undersideTextures[paper];
    mats.backPaperMat.needsUpdate = true;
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

    // Wing / neck / tail articulation weights, derived from the 100% folded frame.
    // Body axis runs from node 0 (beak tip) to node 2 (tail tip) in model XZ.
    const hx0 = finalFrame[0];
    const hz0 = finalFrame[2];
    const bdx = finalFrame[2 * 3] - hx0;
    const bdz = finalFrame[2 * 3 + 2] - hz0;
    const bodyLen = Math.hypot(bdx, bdz) || 1;
    const bux = bdx / bodyLen; // unit vector pointing toward the tail
    const buz = bdz / bodyLen;
    const wux = -buz; // wing axis, perpendicular to the body
    const wuz = bux;

    const wingWeight = new Float32Array(nodeCount);
    const neckWeight = new Float32Array(nodeCount);
    const tailWeight = new Float32Array(nodeCount);
    // Neck pivots where the raised neck meets the body; tail pivots at the back of the body.
    const neckPivotBody = 0.40 * bodyLen;
    const tailPivotBody = 0.93 * bodyLen;
    for (let i = 0; i < nodeCount; i++) {
      const x = finalFrame[i * 3];
      const z = finalFrame[i * 3 + 2];
      const wingProj = Math.abs(x * 0.78 - z * 0.62);
      const bodyProj = Math.abs(x * 0.62 + z * 0.78);
      // Only nodes extending along the two spread wings (not neck/beak/tail)
      if (wingProj > 0.24 && wingProj > bodyProj * 0.9) {
        wingWeight[i] = Math.pow(clamp01((wingProj - 0.24) / 0.72), 1.25);
      }

      const along = (x - hx0) * bux + (z - hz0) * buz;
      const across = Math.abs((x - hx0) * wux + (z - hz0) * wuz);
      // Neck + head: beak tip (node 0) and the raised neck cluster just behind it.
      if (along < neckPivotBody && across < 0.12) {
        neckWeight[i] = smoothstep((neckPivotBody - along) / (neckPivotBody * 0.75));
      }
      // Tail: the single raised tail tip (node 2).
      if (along > tailPivotBody && across < 0.12) {
        tailWeight[i] = smoothstep((along - tailPivotBody) / (bodyLen - tailPivotBody));
      }
    }
    const neckPivot: [number, number, number] = [
      hx0 + bux * neckPivotBody,
      0.0,
      hz0 + buz * neckPivotBody,
    ];
    const tailPivot: [number, number, number] = [
      hx0 + bux * tailPivotBody,
      -0.05,
      hz0 + buz * tailPivotBody,
    ];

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

    // Textures: crisp front Notion table + tonal per-swatch underside Notion table imprints + 4 paper presets
    const frontTableTex = createNotionTableTexture();
    const paperTextures: Record<PaperId, THREE.CanvasTexture> = {
      persimmon: createSolidWashiTexture('#C0673C', '#D67F54', 0.08),
      indigo: createSolidWashiTexture('#3B4D7A', '#4D6296', 0.07),
      moss: createSolidWashiTexture('#5E714C', '#73875F', 0.08),
      sakura: createSakuraWashiTexture(),
    };
    const undersideTextures: Record<PaperId, THREE.CanvasTexture> = {
      persimmon: createNotionTableTexture({ bg: '#F2D8CA', ink: '#8A4021' }),
      indigo: createNotionTableTexture({ bg: '#DCE4EE', ink: '#293961' }),
      moss: createNotionTableTexture({ bg: '#DDE6DA', ink: '#3D4E31' }),
      sakura: createNotionTableTexture({ bg: '#F6DFDC', ink: '#8C2820' }),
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

    // Layer 3 (BackSide): Subtle, tonal Notion table imprint in the same color family (zero gray!)
    const backPaperMat = new THREE.MeshStandardMaterial({
      map: undersideTextures[initialPaper],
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

    materialsRef.current = { frontPaperMat, backPaperMat, mMat, vMat, paperTextures, undersideTextures };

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

      // Flight articulation on the single unbroken sheet:
      //   fly 0.00 -> 0.62: two big, slow, graceful wingbeats (strong downstroke, unhurried upstroke)
      //   fly 0.62 -> 1.00: wings settle into a gentle dihedral and the crane soars out in a glide.
      const flapStart = 0.03;
      const flapEnd = 0.62;
      const flapU = clamp01((fly - flapStart) / (flapEnd - flapStart));
      const flapEnv =
        smoothstep((fly - flapStart) / 0.07) * (1 - smoothstep((fly - (flapEnd - 0.12)) / 0.16));
      // One stroke cycle in [0, 2): asymmetric — quicker downstroke, slower buoyant recovery.
      const cyclePos = (flapU * 2) % 1;
      let stroke: number;
      if (cyclePos < 0.42) {
        stroke = lerp(1, -1, smoothstep(cyclePos / 0.42)); // raised -> swept down
      } else {
        stroke = lerp(-1, 1, smoothstep((cyclePos - 0.42) / 0.58)); // slow recovery up
      }
      if (flapU >= 1) stroke = 1;
      const flapSignal = stroke * flapEnv; // +1 wings up, -1 wings down
      const glideBlend = smoothstep((fly - 0.58) / 0.2);
      const glideFloat = Math.sin(fly * Math.PI * 2.2) * 0.018 * glideBlend;
      // Big sweeping amplitude (~0.50) vs the old 0.18; glide holds a soft dihedral.
      const flapAmp = flapSignal * 0.5 + glideBlend * 0.07 + glideFloat;
      // Subtle buoyant body lift on each downstroke.
      const strokeLift = Math.max(0, -flapSignal) * 0.055;

      // Head/neck & tail: poised reach at launch, counter-balance each wingbeat,
      // then stretch forward / stream behind during the glide.
      const launch = rangeT(t, 0.70, 0.82);
      const neckAngle =
        launch * 0.10 + flapSignal * 0.13 + glideBlend * 0.05;
      const neckReach = launch * 0.03 + Math.max(0, -flapSignal) * 0.035 + glideBlend * 0.09;
      const tailAngle =
        -launch * 0.05 - flapSignal * 0.11 - glideBlend * 0.06;

      // Rotate a weighted node around the wing axis through a pivot (pitch in the body plane).
      const pitchNode = (
        i3: number,
        w: number,
        angle: number,
        pivot: [number, number, number]
      ) => {
        if (w <= 0 || Math.abs(angle) < 1e-5) return;
        const th = angle * w;
        const cs = Math.cos(th);
        const sn = Math.sin(th);
        const rx = currentNodes[i3] - pivot[0];
        const ry = currentNodes[i3 + 1] - pivot[1];
        const rz = currentNodes[i3 + 2] - pivot[2];
        // Rodrigues rotation around axis (wux, 0, wuz)
        const dot = wux * rx + wuz * rz;
        const cx = -wuz * ry;
        const cy = wuz * rx - wux * rz;
        const cz = wux * ry;
        currentNodes[i3] = pivot[0] + rx * cs + cx * sn + wux * dot * (1 - cs);
        currentNodes[i3 + 1] = pivot[1] + ry * cs + cy * sn;
        currentNodes[i3 + 2] = pivot[2] + rz * cs + cz * sn + wuz * dot * (1 - cs);
      };

      for (let i = 0; i < nodeCount; i++) {
        const i3 = i * 3;
        currentNodes[i3] = a0[i3] + (a1[i3] - a0[i3]) * frac;
        currentNodes[i3 + 1] =
          a0[i3 + 1] + (a1[i3 + 1] - a0[i3 + 1]) * frac + wingWeight[i] * flapAmp;
        currentNodes[i3 + 2] = a0[i3 + 2] + (a1[i3 + 2] - a0[i3 + 2]) * frac;

        if (foldProgress > 0.98) {
          pitchNode(i3, neckWeight[i], neckAngle, neckPivot);
          if (neckWeight[i] > 0) {
            currentNodes[i3] -= bux * neckReach * neckWeight[i];
            currentNodes[i3 + 2] -= buz * neckReach * neckWeight[i];
          }
          pitchNode(i3, tailWeight[i], tailAngle, tailPivot);
        }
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

      // Update cursor-steered takeoff heading during hold & early turn (before full liftoff)
      const s = stateRef.current;
      if (t >= 0.50 && t < 0.80) {
        if (s.smoothPointerX < -0.18) {
          s.steerDirX = -1;
        } else if (s.smoothPointerX > 0.12 || Math.abs(s.smoothPointerX) < 0.05) {
          s.steerDirX = 1;
        }
        // Vertical cursor (-1 top .. +1 bottom) steers climb vs level glide
        s.steerPitchY = clamp01(0.45 - s.smoothPointerY * 0.55);
      } else if (t < 0.2) {
        s.steerDirX = 1;
        s.steerPitchY = 0.45;
      }

      const dir = s.steerDirX; // +1 = screen-right, -1 = screen-left
      const targetTurnRotY = dir > 0 ? 4.86 : 1.72; // +3.78 faces beak right, +1.48 faces beak left!

      const baseRotX =
        lerp(Math.PI / 2, 1.12, tiltStage) * (1 - orbitStage) +
        lerp(0.30, 0.20 - (s.steerPitchY - 0.45) * 0.18, turn) * orbitStage;

      // Turn head/beak smoothly across the front to face the steered flight direction — never tail-first!
      const baseRotY =
        lerp(0, 0.35, tiltStage) * (1 - orbitStage) +
        lerp(1.72, targetTurnRotY, turn) * orbitStage +
        fly * 0.08 * dir;

      const baseRotZ =
        lerp(0, 0.02, orbitStage) + (turn * 0.12 + fly * 0.08) * dir;

      craneGroup.rotation.order = 'YXZ';
      craneGroup.rotation.x = baseRotX + s.smoothPointerY * 0.18;
      craneGroup.rotation.y = baseRotY + s.smoothPointerX * 0.28;
      craneGroup.rotation.z = baseRotZ;

      // Refined Japandi scale (40% smaller for generous architectural breathing room)
      const scaleVal = lerp(0.57, 0.97, foldProgress) * lerp(1.0, 0.82, fly);
      craneGroup.scale.setScalar(scaleVal);

      // Position: centered cleanly above bottom dock during fold & hero pause,
      // then accelerating smoothly beak-first in the cursor-steered direction!
      const baseX = lerp(0.14, 0.06, foldProgress);
      const baseY = lerp(0.18, 0.08, foldProgress) + pauseBreath;

      const flyAccel = fly * fly;
      const flyX = (turn * 0.18 + fly * 0.75 + flyAccel * 3.85) * dir;
      const verticalLift = lerp(-0.35, 1.25, s.steerPitchY);
      const flyY =
        turn * 0.05 +
        fly * (0.18 + verticalLift * 0.25) +
        flyAccel * (0.25 + verticalLift * 0.75) +
        strokeLift;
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
      Object.values(undersideTextures).forEach((tx) => tx.dispose());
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
