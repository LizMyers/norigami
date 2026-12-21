/**
 * Single-sheet origami dynamic solver ported to TypeScript from OrigamiSimulator.
 *
 * MIT License
 * Copyright (c) 2018 Amanda Ghassaei
 * https://github.com/amandaghassaei/OrigamiSimulator
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 */

import type {
  CreaseTuple,
  EdgeTuple,
  FaceTuple,
  Vec3Tuple,
} from '../data/craneCreasePattern';

export interface OrigamiSolverConfig {
  axialStiffness?: number;
  creaseStiffness?: number;
  panelStiffness?: number;
  faceStiffness?: number;
  percentDamping?: number;
}

export class OrigamiSolver {
  readonly nodeCount: number;
  readonly faceCount: number;
  readonly edgeCount: number;
  readonly creaseCount: number;

  readonly origPos: Float64Array;
  readonly pos: Float64Array;
  readonly vel: Float64Array;
  readonly force: Float64Array;

  private readonly faces: Int32Array;
  private readonly faceNormals: Float64Array;
  private readonly nominalAngles: Float64Array;

  private readonly edgeN0: Int32Array;
  private readonly edgeN1: Int32Array;
  private readonly edgeLen: Float64Array;
  private readonly edgeK: Float64Array;
  private readonly edgeD: Float64Array;

  private readonly creaseE0: Int32Array;
  private readonly creaseE1: Int32Array;
  private readonly creaseN1: Int32Array;
  private readonly creaseN2: Int32Array;
  private readonly creaseF1: Int32Array;
  private readonly creaseF2: Int32Array;
  private readonly creaseTargetTheta: Float64Array;
  private readonly creaseK: Float64Array;
  private readonly creaseTheta: Float64Array;

  private readonly faceStiffness: number;
  readonly dt: number;

  constructor(
    nodes: Vec3Tuple[],
    faces: FaceTuple[],
    edges: EdgeTuple[],
    creases: CreaseTuple[],
    config: OrigamiSolverConfig = {}
  ) {
    const axialStiffness = config.axialStiffness ?? 20;
    const creaseStiffness = config.creaseStiffness ?? 0.7;
    const panelStiffness = config.panelStiffness ?? 0.7;
    this.faceStiffness = config.faceStiffness ?? 0.2;
    const percentDamping = config.percentDamping ?? 0.45;

    this.nodeCount = nodes.length;
    this.faceCount = faces.length;
    this.edgeCount = edges.length;
    this.creaseCount = creases.length;

    this.origPos = new Float64Array(this.nodeCount * 3);
    this.pos = new Float64Array(this.nodeCount * 3);
    this.vel = new Float64Array(this.nodeCount * 3);
    this.force = new Float64Array(this.nodeCount * 3);

    for (let i = 0; i < this.nodeCount; i++) {
      this.origPos[i * 3] = nodes[i][0];
      this.origPos[i * 3 + 1] = nodes[i][1];
      this.origPos[i * 3 + 2] = nodes[i][2];
      this.pos[i * 3] = nodes[i][0];
      this.pos[i * 3 + 1] = nodes[i][1];
      this.pos[i * 3 + 2] = nodes[i][2];
    }

    // Faces & nominal interior angles
    this.faces = new Int32Array(this.faceCount * 3);
    this.faceNormals = new Float64Array(this.faceCount * 3);
    this.nominalAngles = new Float64Array(this.faceCount * 3);

    for (let i = 0; i < this.faceCount; i++) {
      const a = faces[i][0];
      const b = faces[i][1];
      const c = faces[i][2];
      this.faces[i * 3] = a;
      this.faces[i * 3 + 1] = b;
      this.faces[i * 3 + 2] = c;

      const ax = this.origPos[a * 3], ay = this.origPos[a * 3 + 1], az = this.origPos[a * 3 + 2];
      const bx = this.origPos[b * 3], by = this.origPos[b * 3 + 1], bz = this.origPos[b * 3 + 2];
      const cx = this.origPos[c * 3], cy = this.origPos[c * 3 + 1], cz = this.origPos[c * 3 + 2];

      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const bcx = cx - bx, bcy = cy - by, bcz = cz - bz;

      const lab = Math.hypot(abx, aby, abz) || 1;
      const lac = Math.hypot(acx, acy, acz) || 1;
      const lbc = Math.hypot(bcx, bcy, bcz) || 1;

      const dab_ac = clampDot((abx * acx + aby * acy + abz * acz) / (lab * lac));
      const dab_bc = clampDot(-(abx * bcx + aby * bcy + abz * bcz) / (lab * lbc));
      const dac_bc = clampDot((acx * bcx + acy * bcy + acz * bcz) / (lac * lbc));

      this.nominalAngles[i * 3] = Math.acos(dab_ac);
      this.nominalAngles[i * 3 + 1] = Math.acos(dab_bc);
      this.nominalAngles[i * 3 + 2] = Math.acos(dac_bc);
    }

    // Axial beams
    this.edgeN0 = new Int32Array(this.edgeCount);
    this.edgeN1 = new Int32Array(this.edgeCount);
    this.edgeLen = new Float64Array(this.edgeCount);
    this.edgeK = new Float64Array(this.edgeCount);
    this.edgeD = new Float64Array(this.edgeCount);

    let maxFreq = 0;
    for (let i = 0; i < this.edgeCount; i++) {
      const n0 = edges[i][0];
      const n1 = edges[i][1];
      this.edgeN0[i] = n0;
      this.edgeN1[i] = n1;
      const len = Math.hypot(
        this.origPos[n1 * 3] - this.origPos[n0 * 3],
        this.origPos[n1 * 3 + 1] - this.origPos[n0 * 3 + 1],
        this.origPos[n1 * 3 + 2] - this.origPos[n0 * 3 + 2]
      );
      this.edgeLen[i] = len;
      const k = axialStiffness / Math.max(len, 1e-4);
      this.edgeK[i] = k;
      this.edgeD[i] = percentDamping * 2 * Math.sqrt(k);
      const freq = Math.sqrt(k);
      if (freq > maxFreq) maxFreq = freq;
    }

    // Creases
    this.creaseE0 = new Int32Array(this.creaseCount);
    this.creaseE1 = new Int32Array(this.creaseCount);
    this.creaseN1 = new Int32Array(this.creaseCount);
    this.creaseN2 = new Int32Array(this.creaseCount);
    this.creaseF1 = new Int32Array(this.creaseCount);
    this.creaseF2 = new Int32Array(this.creaseCount);
    this.creaseTargetTheta = new Float64Array(this.creaseCount);
    this.creaseK = new Float64Array(this.creaseCount);
    this.creaseTheta = new Float64Array(this.creaseCount);

    for (let i = 0; i < this.creaseCount; i++) {
      const [e0, e1, n1, n2, f1, f2, targetTheta, type] = creases[i];
      this.creaseE0[i] = e0;
      this.creaseE1[i] = e1;
      this.creaseN1[i] = n1;
      this.creaseN2[i] = n2;
      this.creaseF1[i] = f1;
      this.creaseF2[i] = f2;
      this.creaseTargetTheta[i] = targetTheta;
      const len = Math.hypot(
        this.origPos[e1 * 3] - this.origPos[e0 * 3],
        this.origPos[e1 * 3 + 1] - this.origPos[e0 * 3 + 1],
        this.origPos[e1 * 3 + 2] - this.origPos[e0 * 3 + 2]
      );
      this.creaseK[i] = (type === 0 ? panelStiffness : creaseStiffness) * len;
      this.creaseTheta[i] = 0;
    }

    // OrigamiSimulator's exact dt = 0.9 / (2 * PI * maxNaturalFreq)
    this.dt = (1 / (2 * Math.PI * maxFreq)) * 0.9;
  }

  reset() {
    this.pos.set(this.origPos);
    this.vel.fill(0);
    this.force.fill(0);
    this.creaseTheta.fill(0);
  }

  step(creasePercent: number, substeps = 1) {
    const dt = this.dt;
    const TWO_PI = Math.PI * 2;

    for (let s = 0; s < substeps; s++) {
      this.force.fill(0);

      // 1. Compute face normals
      for (let i = 0; i < this.faceCount; i++) {
        const a = this.faces[i * 3] * 3;
        const b = this.faces[i * 3 + 1] * 3;
        const c = this.faces[i * 3 + 2] * 3;

        const abx = this.pos[b] - this.pos[a];
        const aby = this.pos[b + 1] - this.pos[a + 1];
        const abz = this.pos[b + 2] - this.pos[a + 2];
        const acx = this.pos[c] - this.pos[a];
        const acy = this.pos[c + 1] - this.pos[a + 1];
        const acz = this.pos[c + 2] - this.pos[a + 2];

        const nx = aby * acz - abz * acy;
        const ny = abz * acx - abx * acz;
        const nz = abx * acy - aby * acx;
        const nlen = Math.hypot(nx, ny, nz) || 1;
        this.faceNormals[i * 3] = nx / nlen;
        this.faceNormals[i * 3 + 1] = ny / nlen;
        this.faceNormals[i * 3 + 2] = nz / nlen;
      }

      // 2. Axial beam spring + damping forces
      for (let i = 0; i < this.edgeCount; i++) {
        const i0 = this.edgeN0[i] * 3;
        const i1 = this.edgeN1[i] * 3;
        const dx = this.pos[i1] - this.pos[i0];
        const dy = this.pos[i1 + 1] - this.pos[i0 + 1];
        const dz = this.pos[i1 + 2] - this.pos[i0 + 2];
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-7) continue;

        const strain = 1 - this.edgeLen[i] / len;
        const k = this.edgeK[i];
        const d = this.edgeD[i];

        const fx = dx * strain * k + (this.vel[i1] - this.vel[i0]) * d;
        const fy = dy * strain * k + (this.vel[i1 + 1] - this.vel[i0 + 1]) * d;
        const fz = dz * strain * k + (this.vel[i1 + 2] - this.vel[i0 + 2]) * d;

        this.force[i0] += fx;
        this.force[i0 + 1] += fy;
        this.force[i0 + 2] += fz;
        this.force[i1] -= fx;
        this.force[i1 + 1] -= fy;
        this.force[i1 + 2] -= fz;
      }

      // 3. Crease dihedral angle tracking & angular spring forces
      for (let i = 0; i < this.creaseCount; i++) {
        const e0 = this.creaseE0[i] * 3;
        const e1 = this.creaseE1[i] * 3;
        const n1 = this.creaseN1[i] * 3;
        const n2 = this.creaseN2[i] * 3;
        const f1 = this.creaseF1[i] * 3;
        const f2 = this.creaseF2[i] * 3;

        const cvx = this.pos[e1] - this.pos[e0];
        const cvy = this.pos[e1 + 1] - this.pos[e0 + 1];
        const cvz = this.pos[e1 + 2] - this.pos[e0 + 2];
        const clen = Math.hypot(cvx, cvy, cvz);
        if (clen < 1e-6) continue;
        const ux = cvx / clen;
        const uy = cvy / clen;
        const uz = cvz / clen;

        const n1x = this.faceNormals[f1];
        const n1y = this.faceNormals[f1 + 1];
        const n1z = this.faceNormals[f1 + 2];
        const n2x = this.faceNormals[f2];
        const n2y = this.faceNormals[f2 + 1];
        const n2z = this.faceNormals[f2 + 2];

        const dotN = clampDot(n1x * n2x + n1y * n2y + n1z * n2z);
        // cross(n1, u) . n2
        const crx = n1y * uz - n1z * uy;
        const cry = n1z * ux - n1x * uz;
        const crz = n1x * uy - n1y * ux;
        const yVal = crx * n2x + cry * n2y + crz * n2z;

        const rawTheta = Math.atan2(yVal, dotN);
        let diff = rawTheta - this.creaseTheta[i];
        if (diff < -5.0) diff += TWO_PI;
        else if (diff > 5.0) diff -= TWO_PI;
        const theta = this.creaseTheta[i] + diff;
        this.creaseTheta[i] = theta;

        // Moment arms h1, h2 and projection coefficients coef1, coef2
        const v1x = this.pos[n1] - this.pos[e0];
        const v1y = this.pos[n1 + 1] - this.pos[e0 + 1];
        const v1z = this.pos[n1 + 2] - this.pos[e0 + 2];
        const p1 = ux * v1x + uy * v1y + uz * v1z;
        const h1Sq = v1x * v1x + v1y * v1y + v1z * v1z - p1 * p1;

        const v2x = this.pos[n2] - this.pos[e0];
        const v2y = this.pos[n2 + 1] - this.pos[e0 + 1];
        const v2z = this.pos[n2 + 2] - this.pos[e0 + 2];
        const p2 = ux * v2x + uy * v2y + uz * v2z;
        const h2Sq = v2x * v2x + v2y * v2y + v2z * v2z - p2 * p2;

        if (h1Sq < 1e-10 || h2Sq < 1e-10) continue;
        const h1 = Math.sqrt(h1Sq);
        const h2 = Math.sqrt(h2Sq);
        const coef1 = p1 / clen;
        const coef2 = p2 / clen;

        const target = this.creaseTargetTheta[i] * creasePercent;
        const angForce = this.creaseK[i] * (target - theta);

        const invH1 = angForce / h1;
        const invH2 = angForce / h2;

        // Wingtip nodes n1, n2
        this.force[n1] += invH1 * n1x;
        this.force[n1 + 1] += invH1 * n1y;
        this.force[n1 + 2] += invH1 * n1z;

        this.force[n2] += invH2 * n2x;
        this.force[n2 + 1] += invH2 * n2y;
        this.force[n2 + 2] += invH2 * n2z;

        // Crease reaction on e0 (1 - coef) and e1 (coef)
        const c1a = (1 - coef1) * invH1;
        const c2a = (1 - coef2) * invH2;
        this.force[e0] -= c1a * n1x + c2a * n2x;
        this.force[e0 + 1] -= c1a * n1y + c2a * n2y;
        this.force[e0 + 2] -= c1a * n1z + c2a * n2z;

        const c1b = coef1 * invH1;
        const c2b = coef2 * invH2;
        this.force[e1] -= c1b * n1x + c2b * n2x;
        this.force[e1 + 1] -= c1b * n1y + c2b * n2y;
        this.force[e1 + 2] -= c1b * n1z + c2b * n2z;
      }

      // 4. Face interior-angle stiffness (keeps every paper facet rigid & prevents shear)
      const faceStiff = this.faceStiffness;
      for (let i = 0; i < this.faceCount; i++) {
        const a = this.faces[i * 3] * 3;
        const b = this.faces[i * 3 + 1] * 3;
        const c = this.faces[i * 3 + 2] * 3;

        let abx = this.pos[b] - this.pos[a];
        let aby = this.pos[b + 1] - this.pos[a + 1];
        let abz = this.pos[b + 2] - this.pos[a + 2];
        let acx = this.pos[c] - this.pos[a];
        let acy = this.pos[c + 1] - this.pos[a + 1];
        let acz = this.pos[c + 2] - this.pos[a + 2];
        let bcx = this.pos[c] - this.pos[b];
        let bcy = this.pos[c + 1] - this.pos[b + 1];
        let bcz = this.pos[c + 2] - this.pos[b + 2];

        const lab = Math.hypot(abx, aby, abz);
        const lac = Math.hypot(acx, acy, acz);
        const lbc = Math.hypot(bcx, bcy, bcz);
        if (lab < 1e-7 || lac < 1e-7 || lbc < 1e-7) continue;

        abx /= lab; aby /= lab; abz /= lab;
        acx /= lac; acy /= lac; acz /= lac;
        bcx /= lbc; bcy /= lbc; bcz /= lbc;

        const angA = Math.acos(clampDot(abx * acx + aby * acy + abz * acz));
        const angB = Math.acos(clampDot(-(abx * bcx + aby * bcy + abz * bcz)));
        const angC = Math.acos(clampDot(acx * bcx + acy * bcy + acz * bcz));

        const dA = (this.nominalAngles[i * 3] - angA) * faceStiff;
        const dB = (this.nominalAngles[i * 3 + 1] - angB) * faceStiff;
        const dC = (this.nominalAngles[i * 3 + 2] - angC) * faceStiff;

        const nx = this.faceNormals[i * 3];
        const ny = this.faceNormals[i * 3 + 1];
        const nz = this.faceNormals[i * 3 + 2];

        const nABx = (ny * abz - nz * aby) / lab;
        const nABy = (nz * abx - nx * abz) / lab;
        const nABz = (nx * aby - ny * abx) / lab;

        const nACx = (ny * acz - nz * acy) / lac;
        const nACy = (nz * acx - nx * acz) / lac;
        const nACz = (nx * acy - ny * acx) / lac;

        const nBCx = (ny * bcz - nz * bcy) / lbc;
        const nBCy = (nz * bcx - nx * bcz) / lbc;
        const nBCz = (nx * bcy - ny * bcx) / lbc;

        // Node A
        this.force[a] += -dA * (nACx - nABx) - dB * nABx + dC * nACx;
        this.force[a + 1] += -dA * (nACy - nABy) - dB * nABy + dC * nACy;
        this.force[a + 2] += -dA * (nACz - nABz) - dB * nABz + dC * nACz;

        // Node B
        this.force[b] += -dA * nABx + dB * (nABx + nBCx) - dC * nBCx;
        this.force[b + 1] += -dA * nABy + dB * (nABy + nBCy) - dC * nBCy;
        this.force[b + 2] += -dA * nABz + dB * (nABz + nBCz) - dC * nBCz;

        // Node C
        this.force[c] += dA * nACx - dB * nBCx + dC * (nBCx - nACx);
        this.force[c + 1] += dA * nACy - dB * nBCy + dC * (nBCy - nACy);
        this.force[c + 2] += dA * nACz - dB * nBCz + dC * (nBCz - nACz);
      }

      // 5. Symplectic Euler integration + recenter COM to origin
      let cx = 0, cy = 0, cz = 0;
      for (let i = 0; i < this.nodeCount * 3; i += 3) {
        const vx = this.vel[i] + this.force[i] * dt;
        const vy = this.vel[i + 1] + this.force[i + 1] * dt;
        const vz = this.vel[i + 2] + this.force[i + 2] * dt;
        this.vel[i] = vx;
        this.vel[i + 1] = vy;
        this.vel[i + 2] = vz;

        const px = this.pos[i] + vx * dt;
        const py = this.pos[i + 1] + vy * dt;
        const pz = this.pos[i + 2] + vz * dt;
        this.pos[i] = px;
        this.pos[i + 1] = py;
        this.pos[i + 2] = pz;

        cx += px;
        cy += py;
        cz += pz;
      }

      const invN = 1 / this.nodeCount;
      cx *= invN;
      cy *= invN;
      cz *= invN;
      for (let i = 0; i < this.nodeCount * 3; i += 3) {
        this.pos[i] -= cx;
        this.pos[i + 1] -= cy;
        this.pos[i + 2] -= cz;
      }
    }
  }

  /**
   * Precompute a deterministic sequence of solved single-sheet origami frames
   * from foldPercent = 0 to maxFoldPercent so scrubbing is 100% instant & rock-solid.
   */
  precomputeTrajectory(frameCount = 72, maxFoldPercent = 0.96, substepsPerFrame = 55): Float32Array[] {
    this.reset();
    const frames: Float32Array[] = [];
    frames.push(new Float32Array(this.pos));

    for (let f = 1; f < frameCount; f++) {
      const target = (f / (frameCount - 1)) * maxFoldPercent;
      this.step(target, substepsPerFrame);
      // Extra settling at the final folded crane pose
      if (f === frameCount - 1) {
        this.step(target, 120);
      }
      frames.push(new Float32Array(this.pos));
    }
    return frames;
  }
}

function clampDot(x: number): number {
  return x < -1 ? -1 : x > 1 ? 1 : x;
}
