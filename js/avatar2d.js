const FINGER_CHAINS = [
  [0, 1, 2, 3, 4],     // Thumb
  [0, 5, 6, 7, 8],     // Index
  [0, 9, 10, 11, 12],  // Middle
  [0, 13, 14, 15, 16], // Ring
  [0, 17, 18, 19, 20]  // Pinky
];

const PAL = {
  skinBase:  "#e2b090",
  skinShade: "#c98c6b",
  lineart:   "#1a1311", // Very dark brown for a softer look than pure black
  
  hairBase:  "#2b211e",
  hairHighlight: "#4a3b38",
  
  sweaterBase: "#2e445c",
  sweaterShade: "#1e2f42",
  sweaterRib:  "#1a2836",
  
  glasses: "#1c2633",
  eyeWhite: "#ffffff",
  iris: "#6b3d1f",
  pupil: "#000000",
  
  mouth: "#9c5a5a",
};

class Avatar2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.speed = 1.0;
    this.isPlaying = false;
    this.rafId = null;
    this.showLandmarks = false;

    // Crisp HiDPI setup
    this.w = 640;
    this.h = 540;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = this.w * dpr;
    canvas.height = this.h * dpr;
    this.ctx.scale(dpr, dpr);
    this.ctx.lineJoin = "round";
    this.ctx.lineCap = "round";

    this._idleRAF = null;
    this._inClip = false;
    this._time = 0;
    this._lastRH = false;
    this._lastLH = false;
    this._lastIdleDraw = 0;
    this.enableIdle = true;

    this.lastPose = this.makeIdleFrame();
    this.drawFrame(this.lastPose, true, true);
    this._startIdle();
  }

  makeIdleFrame() {
    const pts = Array.from({ length: 58 }, () => [0, 0]);
    
    // Torso (Shoulders, Elbows, Wrists) - Matches reference image arms out
    pts[42] = [0.65, 0.52]; // L Shoulder
    pts[43] = [0.35, 0.52]; // R Shoulder
    pts[44] = [0.78, 0.68]; // L Elbow
    pts[45] = [0.22, 0.68]; // R Elbow
    pts[46] = [0.70, 0.80]; // L Wrist
    pts[47] = [0.30, 0.80]; // R Wrist

    // Face (Forehead, Chin, Cheeks, Eyes, Brows, Lips)
    pts[48] = [0.50, 0.18]; // Forehead
    pts[49] = [0.50, 0.38]; // Chin
    pts[50] = [0.42, 0.28]; // L Cheek
    pts[51] = [0.58, 0.28]; // R Cheek
    pts[52] = [0.455, 0.26]; // L Eye
    pts[53] = [0.545, 0.26]; // R Eye
    pts[54] = [0.455, 0.22]; // L Brow
    pts[55] = [0.545, 0.22]; // R Brow
    pts[56] = [0.50, 0.35]; // Upper Lip
    pts[57] = [0.50, 0.36]; // Lower Lip

    // Left Hand (Open Palm)
    pts[21] = [0.70, 0.80]; // Wrist
    pts[22] = [0.68, 0.77]; pts[23] = [0.66, 0.74]; pts[24] = [0.64, 0.72]; pts[25] = [0.63, 0.71];
    pts[26] = [0.71, 0.75]; pts[27] = [0.72, 0.69]; pts[28] = [0.73, 0.66]; pts[29] = [0.74, 0.64];
    pts[30] = [0.73, 0.75]; pts[31] = [0.74, 0.68]; pts[32] = [0.75, 0.64]; pts[33] = [0.76, 0.62];
    pts[34] = [0.75, 0.76]; pts[35] = [0.76, 0.70]; pts[36] = [0.77, 0.66]; pts[37] = [0.78, 0.64];
    pts[38] = [0.77, 0.78]; pts[39] = [0.78, 0.73]; pts[40] = [0.79, 0.70]; pts[41] = [0.80, 0.68];

    // Right Hand (Open Palm)
    pts[0] = [0.30, 0.80]; // Wrist
    pts[1] = [0.32, 0.77]; pts[2] = [0.34, 0.74]; pts[3] = [0.36, 0.72]; pts[4] = [0.37, 0.71];
    pts[5] = [0.29, 0.75]; pts[6] = [0.28, 0.69]; pts[7] = [0.27, 0.66]; pts[8] = [0.26, 0.64];
    pts[9] = [0.27, 0.75]; pts[10] = [0.26, 0.68]; pts[11] = [0.25, 0.64]; pts[12] = [0.24, 0.62];
    pts[13] = [0.25, 0.76]; pts[14] = [0.24, 0.70]; pts[15] = [0.23, 0.66]; pts[16] = [0.22, 0.64];
    pts[17] = [0.23, 0.78]; pts[18] = [0.22, 0.73]; pts[19] = [0.21, 0.70]; pts[20] = [0.20, 0.68];

    return pts;
  }

  blendFrames(f1, f2, t, smooth = true) {
    const e = smooth ? t * t * (3 - 2 * t) : t;
    const out = new Array(58);
    for (let i = 0; i < 58; i++) {
      const a = f1[i], b = f2[i];
      const aOk = Math.abs(a[0]) + Math.abs(a[1]) > 0.001;
      const bOk = Math.abs(b[0]) + Math.abs(b[1]) > 0.001;
      if (aOk && bOk) {
        out[i] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      } else {
        out[i] = e < 0.5 ? a : b;
      }
    }
    return out;
  }

  toPx(pt) {
    return [pt[0] * this.w, pt[1] * this.h];
  }

  drawBackdrop() {
    const ctx = this.ctx;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, this.w, this.h);
  }

  drawFrame(pts, rhValid, lhValid, time) {
    const ctx = this.ctx;
    this._lastRH = rhValid;
    this._lastLH = lhValid;

    this.drawBackdrop();

    const P = new Array(58);
    for (let i = 0; i < 58; i++) P[i] = this.toPx(pts[i]);

    const lSh = P[42], rSh = P[43];
    const lEl = P[44], rEl = P[45];
    const lWr = P[46], rWr = P[47];

    const leftScreenSh  = lSh[0] < rSh[0] ? lSh : rSh;
    const rightScreenSh = lSh[0] < rSh[0] ? rSh : lSh;
    const midShX = (leftScreenSh[0] + rightScreenSh[0]) / 2;
    const midShY = (leftScreenSh[1] + rightScreenSh[1]) / 2;
    const shDist = Math.hypot(rightScreenSh[0] - leftScreenSh[0], rightScreenSh[1] - leftScreenSh[1]) || 175;

    const forehead = P[48], chin = P[49], lCheek = P[50], rCheek = P[51];
    const headCx = (lCheek[0] + rCheek[0]) / 2 || midShX;
    const headCy = (forehead[1] + chin[1]) / 2 || (midShY - shDist * 0.65);
    
    // Stable head proportions to prevent distortion
    const headRx = Math.max(40, Math.min(60, Math.abs(rCheek[0] - lCheek[0]) * 0.75));
    const headRy = Math.max(50, Math.min(75, Math.abs(chin[1] - forehead[1]) * 0.65));

    const bob = time ? Math.sin(time * 2) * 1.5 : 0;

    ctx.save();
    ctx.translate(0, bob);

    // --- LAYER 1: TORSO & NECK (Background) ---
    this.drawTorso(leftScreenSh, rightScreenSh, midShX, midShY, shDist);
    this.drawNeck(headCx, headCy, headRx, headRy, midShX, midShY);
    
    // --- LAYER 2: HEAD (Behind Hands) ---
    this.drawHead(P, headCx, headCy, headRx, headRy);

    // --- LAYER 3: ARMS & HANDS (Foreground so they never clip behind face) ---
    const rhWrist = rhValid ? P[0] : rWr;
    const lhWrist = lhValid ? P[21] : lWr;
    
    this.drawArm(rSh, rEl, rhWrist);
    this.drawArm(lSh, lEl, lhWrist);

    if (rhValid) this.drawHandPx(P.slice(0, 21));
    else this.drawRestingHand(rWr);

    if (lhValid) this.drawHandPx(P.slice(21, 42));
    else this.drawRestingHand(lWr);

    ctx.restore();
  }

  drawNeck(cx, cy, rx, ry, midShX, midShY) {
    const ctx = this.ctx;
    const topY = cy + ry * 0.45;
    const botY = midShY + 15;
    const w = rx * 0.4;

    // Neck Base
    ctx.beginPath();
    ctx.moveTo(cx - w, topY);
    ctx.lineTo(cx - w * 1.1, botY);
    ctx.lineTo(cx + w * 1.1, botY);
    ctx.lineTo(cx + w, topY);
    ctx.closePath();
    ctx.fillStyle = PAL.skinBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Neck Shadow
    ctx.fillStyle = PAL.skinShade;
    ctx.beginPath();
    ctx.moveTo(cx - w, topY);
    ctx.lineTo(cx + w, topY);
    ctx.lineTo(cx + w * 1.1, botY);
    ctx.lineTo(cx + w * 0.3, botY);
    ctx.lineTo(cx + w * 0.3, topY);
    ctx.closePath();
    ctx.fill();
  }

  drawTorso(ls, rs, midX, midY, d) {
    const ctx = this.ctx;
    const bottom = this.h + 50;

    // Main Sweater Body
    ctx.beginPath();
    ctx.moveTo(ls[0] - d * 0.05, ls[1]);
    // Shoulder to armpit
    ctx.quadraticCurveTo(ls[0] - d * 0.15, ls[1] + d * 0.2, ls[0] - d * 0.05, ls[1] + d * 0.4);
    // Side down to waist
    ctx.lineTo(ls[0] - d * 0.1, bottom);
    ctx.lineTo(rs[0] + d * 0.1, bottom);
    // Right side up
    ctx.lineTo(rs[0] + d * 0.05, rs[1] + d * 0.4);
    ctx.quadraticCurveTo(rs[0] + d * 0.15, rs[1] + d * 0.2, rs[0] + d * 0.05, rs[1]);
    
    // Collar dip
    ctx.quadraticCurveTo(midX, midY + d * 0.15, ls[0] - d * 0.05, ls[1]);
    ctx.closePath();

    ctx.fillStyle = PAL.sweaterBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Sweater Shading (Under arms and sides)
    ctx.fillStyle = PAL.sweaterShade;
    // Left shadow
    ctx.beginPath();
    ctx.moveTo(ls[0] - d * 0.05, ls[1] + d * 0.4);
    ctx.lineTo(ls[0] - d * 0.1, bottom);
    ctx.lineTo(ls[0] - d * 0.25, bottom);
    ctx.quadraticCurveTo(ls[0] - d * 0.1, ls[1] + d * 0.5, ls[0] - d * 0.05, ls[1] + d * 0.4);
    ctx.fill();
    // Right shadow
    ctx.beginPath();
    ctx.moveTo(rs[0] + d * 0.05, rs[1] + d * 0.4);
    ctx.lineTo(rs[0] + d * 0.1, bottom);
    ctx.lineTo(rs[0] + d * 0.25, bottom);
    ctx.quadraticCurveTo(rs[0] + d * 0.1, rs[1] + d * 0.5, rs[0] + d * 0.05, rs[1] + d * 0.4);
    ctx.fill();

    // Ribbed Collar
    ctx.beginPath();
    ctx.moveTo(ls[0] + d * 0.15, ls[1] - d * 0.02);
    ctx.quadraticCurveTo(midX, midY + d * 0.12, rs[0] - d * 0.15, rs[1] - d * 0.02);
    ctx.strokeStyle = PAL.sweaterRib;
    ctx.lineWidth = 10;
    ctx.stroke();

    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  drawArm(sh, el, wr) {
    const ctx = this.ctx;
    const sleeveW = 32;
    const foreW = 22;

    // Calculate angle for cuff
    const ux = wr[0] - el[0], uy = wr[1] - el[1];
    const ul = Math.hypot(ux, uy) || 1;
    
    // Sleeve Path (Upper Arm)
    ctx.beginPath();
    ctx.moveTo(sh[0], sh[1]);
    ctx.lineTo(el[0], el[1]);
    
    // Draw thick outline first
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = sleeveW + 6;
    ctx.stroke();
    
    // Draw inner sleeve
    ctx.strokeStyle = PAL.sweaterBase;
    ctx.lineWidth = sleeveW;
    ctx.stroke();

    // Forearm Sleeve Path
    ctx.beginPath();
    ctx.moveTo(el[0], el[1]);
    // Stop slightly before wrist for the cuff
    const cuffLength = 18;
    const cuffX = wr[0] - (ux / ul) * cuffLength;
    const cuffY = wr[1] - (uy / ul) * cuffLength;
    ctx.lineTo(cuffX, cuffY);

    // Forearm outline
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = foreW + 6;
    ctx.stroke();
    
    // Forearm fill
    ctx.strokeStyle = PAL.sweaterBase;
    ctx.lineWidth = foreW;
    ctx.stroke();

    // Ribbed Cuff
    ctx.beginPath();
    ctx.moveTo(cuffX, cuffY);
    ctx.lineTo(wr[0], wr[1]);
    
    // Cuff outline
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = foreW + 6;
    ctx.stroke();

    // Cuff fill
    ctx.strokeStyle = PAL.sweaterRib;
    ctx.lineWidth = foreW;
    ctx.stroke();

    // Cuff detail lines
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cuffX - (uy/ul)*foreW/2, cuffY + (ux/ul)*foreW/2);
    ctx.lineTo(cuffX + (uy/ul)*foreW/2, cuffY - (ux/ul)*foreW/2);
    ctx.stroke();
  }

  drawHead(P, cx, cy, rx, ry) {
    const ctx = this.ctx;
    
    // 1. Ears
    ctx.fillStyle = PAL.skinBase;
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(cx + dir * rx * 0.95, cy + ry * 0.05, rx * 0.15, ry * 0.18, dir * 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      
      // Inner ear
      ctx.beginPath();
      ctx.arc(cx + dir * rx * 0.98, cy + ry * 0.05, rx * 0.07, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 2. Face Base (Human jawline)
    ctx.beginPath();
    ctx.moveTo(cx, cy - ry);
    // Right side down to jaw
    ctx.bezierCurveTo(cx + rx * 1.05, cy - ry, cx + rx * 1.05, cy + ry * 0.2, cx + rx * 0.8, cy + ry * 0.65);
    // Chin
    ctx.quadraticCurveTo(cx, cy + ry * 1.15, cx - rx * 0.8, cy + ry * 0.65);
    // Left side up to top
    ctx.bezierCurveTo(cx - rx * 1.05, cy + ry * 0.2, cx - rx * 1.05, cy - ry, cx, cy - ry);
    ctx.closePath();
    
    ctx.fillStyle = PAL.skinBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Face Shading (Right side)
    ctx.fillStyle = PAL.skinShade;
    ctx.beginPath();
    ctx.moveTo(cx + rx * 0.3, cy - ry);
    ctx.bezierCurveTo(cx + rx * 0.8, cy - ry * 0.5, cx + rx * 0.8, cy + ry * 0.4, cx + rx * 0.6, cy + ry * 0.65);
    ctx.quadraticCurveTo(cx, cy + ry * 1.15, cx - rx * 0.8, cy + ry * 0.65);
    ctx.lineTo(cx + rx * 1.05, cy + ry * 0.65); // Rough fill block
    ctx.fill();

    // 3. Hair (Back & Sides)
    ctx.beginPath();
    ctx.moveTo(cx - rx * 1.05, cy);
    ctx.bezierCurveTo(cx - rx * 1.1, cy - ry * 1.2, cx + rx * 1.1, cy - ry * 1.2, cx + rx * 1.05, cy);
    ctx.lineTo(cx + rx * 0.95, cy - ry * 0.2);
    ctx.bezierCurveTo(cx + rx * 0.5, cy - ry * 0.8, cx - rx * 0.5, cy - ry * 0.8, cx - rx * 0.95, cy - ry * 0.2);
    ctx.closePath();
    ctx.fillStyle = PAL.hairBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3;
    ctx.stroke();

    // 4. Hair (Swept Front Bangs)
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.95, cy - ry * 0.2);
    ctx.bezierCurveTo(cx - rx * 0.5, cy - ry * 0.8, cx + rx * 0.5, cy - ry * 0.8, cx + rx * 0.95, cy - ry * 0.2);
    // Right swoop down
    ctx.bezierCurveTo(cx + rx * 0.8, cy - ry * 0.5, cx + rx * 0.7, cy - ry * 0.6, cx + rx * 0.5, cy - ry * 0.6);
    // Waves across
    ctx.lineTo(cx + rx * 0.1, cy - ry * 0.75);
    ctx.lineTo(cx - rx * 0.2, cy - ry * 0.65);
    ctx.lineTo(cx - rx * 0.5, cy - ry * 0.55);
    ctx.closePath();
    ctx.fillStyle = PAL.hairBase;
    ctx.fill();
    ctx.stroke();

    // Hair Highlights
    ctx.strokeStyle = PAL.hairHighlight;
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(cx - rx * 0.2, cy - ry * 0.75); ctx.lineTo(cx - rx * 0.4, cy - ry * 0.5); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + rx * 0.2, cy - ry * 0.7); ctx.lineTo(cx + rx * 0.4, cy - ry * 0.5); ctx.stroke();

    // 5. Eyes & Glasses
    const lEye = P[52], rEye = P[53];
    const eyeR = rx * 0.16;
    
    for (const eye of [lEye, rEye]) {
      // Sclera
      ctx.beginPath();
      ctx.ellipse(eye[0], eye[1], eyeR, eyeR * 1.1, 0, 0, Math.PI * 2);
      ctx.fillStyle = PAL.eyeWhite;
      ctx.fill();
      ctx.strokeStyle = PAL.lineart;
      ctx.lineWidth = 2;
      ctx.stroke();

      // Iris
      ctx.beginPath();
      ctx.arc(eye[0], eye[1], eyeR * 0.7, 0, Math.PI * 2);
      ctx.fillStyle = PAL.iris;
      ctx.fill();
      ctx.strokeStyle = PAL.lineart;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Pupil
      ctx.beginPath();
      ctx.arc(eye[0], eye[1], eyeR * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = PAL.pupil;
      ctx.fill();

      // Catchlight
      ctx.beginPath();
      ctx.arc(eye[0] - eyeR * 0.2, eye[1] - eyeR * 0.2, eyeR * 0.2, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      // Thick Eyelid Line
      ctx.beginPath();
      ctx.arc(eye[0], eye[1], eyeR, Math.PI * 1.15, Math.PI * 1.85);
      ctx.lineWidth = 3;
      ctx.strokeStyle = PAL.lineart;
      ctx.stroke();
    }

    // Glasses
    ctx.strokeStyle = PAL.glasses;
    ctx.lineWidth = 3.5;
    // Lenses
    ctx.beginPath(); ctx.ellipse(lEye[0], lEye[1], eyeR * 1.6, eyeR * 1.5, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(rEye[0], rEye[1], eyeR * 1.6, eyeR * 1.5, 0, 0, Math.PI * 2); ctx.stroke();
    // Bridge
    ctx.beginPath(); ctx.moveTo(lEye[0] + eyeR * 1.6, lEye[1]); ctx.quadraticCurveTo(cx, lEye[1] - 6, rEye[0] - eyeR * 1.6, rEye[1]); ctx.stroke();
    // Arms to ears
    ctx.beginPath(); ctx.moveTo(lEye[0] - eyeR * 1.6, lEye[1]); ctx.lineTo(cx - rx * 0.95, lEye[1] - 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(rEye[0] + eyeR * 1.6, rEye[1]); ctx.lineTo(cx + rx * 0.95, rEye[1] - 2); ctx.stroke();

    // 6. Eyebrows
    const lBrow = P[54], rBrow = P[55];
    ctx.fillStyle = PAL.hairBase;
    for (const brow of [lBrow, rBrow]) {
      ctx.beginPath();
      ctx.ellipse(brow[0], brow[1], rx * 0.18, ry * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 7. Nose
    ctx.beginPath();
    ctx.moveTo(cx - rx * 0.05, cy + ry * 0.05);
    ctx.quadraticCurveTo(cx - rx * 0.12, cy + ry * 0.2, cx - rx * 0.02, cy + ry * 0.22);
    ctx.lineTo(cx + rx * 0.05, cy + ry * 0.22);
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 8. Mouth (Expressive line)
    const uLip = P[56], lLip = P[57];
    const my = (uLip[1] + lLip[1]) / 2;
    const mw = rx * 0.22;
    const open = Math.abs(lLip[1] - uLip[1]);

    if (open > 3) {
      // Open mouth
      ctx.beginPath();
      ctx.ellipse(cx, my, mw, open * 0.6, 0, 0, Math.PI * 2);
      ctx.fillStyle = PAL.mouth;
      ctx.fill();
      ctx.strokeStyle = PAL.lineart;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    } else {
      // Smile
      ctx.beginPath();
      ctx.moveTo(cx - mw, my);
      ctx.quadraticCurveTo(cx, my + mw * 0.6, cx + mw, my);
      ctx.strokeStyle = PAL.lineart;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  drawHandPx(px) {
    const ctx = this.ctx;

    // Calculate hand scale based on palm length
    const palmLen = Math.hypot(px[9][0] - px[0][0], px[9][1] - px[0][1]) || 32;
    const baseThick = Math.max(8, Math.min(16, palmLen * 0.3));

    // 1. Palm Outline and Fill
    ctx.beginPath();
    const palmIndices = [0, 1, 2, 5, 9, 13, 17];
    ctx.moveTo(px[0][0], px[0][1]);
    for (let i = 1; i < palmIndices.length; i++) {
      const p = px[palmIndices[i]];
      ctx.lineTo(p[0], p[1]);
    }
    ctx.closePath();
    
    ctx.fillStyle = PAL.skinBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // 2. Fingers
    for (let f = 0; f < FINGER_CHAINS.length; f++) {
      const chain = FINGER_CHAINS[f];
      // Thumb is thicker
      const isThumb = f === 0;
      const fingerW = isThumb ? baseThick * 1.1 : baseThick * (1 - (f - 1) * 0.1);

      // Trace the finger as a thick line
      ctx.beginPath();
      ctx.moveTo(px[chain[1]][0], px[chain[1]][1]);
      
      // Use quadratic curves for smoother finger joints
      for (let i = 2; i < chain.length; i++) {
        const prev = px[chain[i-1]];
        const cur = px[chain[i]];
        const midX = (prev[0] + cur[0]) / 2;
        const midY = (prev[1] + cur[1]) / 2;
        ctx.quadraticCurveTo(prev[0], prev[1], midX, midY);
        if (i === chain.length - 1) ctx.lineTo(cur[0], cur[1]);
      }

      // Draw outline
      ctx.strokeStyle = PAL.lineart;
      ctx.lineWidth = fingerW + 4;
      ctx.stroke();

      // Draw skin fill
      ctx.strokeStyle = PAL.skinBase;
      ctx.lineWidth = fingerW;
      ctx.stroke();
    }

    // 3. Add flat shading to the hand (right side shadow)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(px[0][0], px[0][1]);
    for (let i = 1; i < 21; i++) {
      ctx.lineTo(px[i][0], px[i][1]);
    }
    ctx.clip();
    
    ctx.fillStyle = PAL.skinShade;
    // Shift shadow to the right based on hand orientation
    ctx.beginPath();
    ctx.arc(px[9][0] + baseThick * 1.5, px[9][1], baseThick * 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (this.showLandmarks) {
      ctx.fillStyle = "#34d399";
      for (const p of px) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawRestingHand(wr) {
    const ctx = this.ctx;
    ctx.beginPath();
    ctx.arc(wr[0], wr[1], 14, 0, Math.PI * 2);
    ctx.fillStyle = PAL.skinBase;
    ctx.fill();
    ctx.strokeStyle = PAL.lineart;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  _startIdle() {
    if (!this.enableIdle || this._idleRAF || this._inClip) return;
    const loop = (now) => {
      if (this._inClip || this.isPlaying) { this._idleRAF = null; return; }
      if (!this._lastIdleDraw || now - this._lastIdleDraw > 33) {
        this._time += 0.033;
        this.drawFrame(this.lastPose, this._lastRH, this._lastLH, this._time);
        this._lastIdleDraw = now;
      }
      this._idleRAF = requestAnimationFrame(loop);
    };
    this._idleRAF = requestAnimationFrame(loop);
  }

  _stopIdle() {
    if (this._idleRAF) { cancelAnimationFrame(this._idleRAF); this._idleRAF = null; }
  }

  stop() {
    this.isPlaying = false;
    this._inClip = false;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this._stopIdle();
  }

  playClip(clip) {
    return new Promise((resolve) => {
      if (!this.isPlaying) return resolve();
      this._inClip = true;
      this._stopIdle();

      const frames = clip.frames;
      const rv = clip.rh_valid || [];
      const lv = clip.lh_valid || [];
      const N = frames.length;
      const startPose = this.lastPose;
      const firstPose = frames[0];
      const blendMs = 220 / this.speed;
      const frameMs = (1000 / (clip.fps || 24)) / this.speed;
      const startTime = performance.now();

      const finish = () => { this._inClip = false; this._startIdle(); resolve(); };

      const step = (now) => {
        if (!this.isPlaying) return finish();
        const elapsed = now - startTime;

        if (elapsed < blendMs) {
          const t = elapsed / blendMs;
          this.drawFrame(this.blendFrames(startPose, firstPose, t, true), rv[0], lv[0]);
          this.rafId = requestAnimationFrame(step);
          return;
        }

        const ft = (elapsed - blendMs) / frameMs;
        if (ft >= N - 1) {
          this.lastPose = frames[N - 1];
          this.drawFrame(this.lastPose, rv[N - 1], lv[N - 1]);
          return finish();
        }

        const i0 = Math.floor(ft);
        const frac = ft - i0;
        this.lastPose = this.blendFrames(frames[i0], frames[i0 + 1], frac, false);
        this.drawFrame(this.lastPose, rv[i0], lv[i0]);
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    });
  }

  returnToIdle() {
    const idle = this.makeIdleFrame();
    this.lastPose = idle;
    this.drawFrame(idle, false, false);
  }
}