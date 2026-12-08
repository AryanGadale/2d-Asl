class PuppetAvatar2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.speed = 1.0;
    this.isPlaying = false;
    this.rafId = null;

    // Crisp HiDPI setup
    this.w = 640;
    this.h = 540;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = this.w * dpr;
    canvas.height = this.h * dpr;
    this.ctx.scale(dpr, dpr);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";

    // Tight clean source rectangles inside the 2048x2048 PNG assets
    this.crop = {
      torso:    { sx: 475, sy: 251, sw: 1096, sh: 1584 },
      head:     { sx: 500, sy: 166, sw: 1046, sh: 1715 },
      upperArm: { sx: 822, sy: 204, sw: 404,  sh: 1120 },
      lowerArm: { sx: 846, sy: 535, sw: 379,  sh: 1308 },
      palm:     { sx: 318, sy: 270, sw: 1294, sh: 1684 },
      thumb:    { sx: 749, sy: 379, sw: 533,  sh: 1308 },
      index:    { sx: 842, sy: 294, sw: 363,  sh: 1444 },
      middle:   { sx: 836, sy: 277, sw: 366,  sh: 1511 },
      ring:     { sx: 842, sy: 294, sw: 362,  sh: 1444 },
      pinky:    { sx: 831, sy: 328, sw: 382,  sh: 1410 }
    };

    this.knuckleSkinColor = "#d59168";
    this._phys = null;

    this._nextBlinkAt = Date.now() + 3000 + Math.random() * 2000;
    this._blinkUntil = 0;

    this.img = {
      head: new Image(), headBlink: new Image(), torso: new Image(),
      upperArm: new Image(), lowerArm: new Image(),
      palm: new Image(), fist: new Image(),
      thumb: new Image(), index: new Image(), middle: new Image(), ring: new Image(), pinky: new Image()
    };

    this.isLoaded = false;
    let loadedCount = 0;
    const totalImages = Object.keys(this.img).length;
    const markDone = () => {
      loadedCount++;
      if (loadedCount === totalImages) {
        this.isLoaded = true;
        this.lastPose = this.makeIdleFrame();
        this.drawFrame(this.lastPose, true, true, 0);
        this._startIdle();
      }
    };

    const loadImg = (img, src, fallbackSrc = null) => {
      let triedFallback = false;
      img.onload = () => markDone();
      img.onerror = () => {
        if (fallbackSrc && !triedFallback) {
          triedFallback = true;
          img.src = fallbackSrc;
        } else {
          console.error(`Failed to load: ${img.src}`);
          markDone();
        }
      };
      img.src = src;
    };

    loadImg(this.img.head, "./head.png");
    loadImg(this.img.headBlink, "./head_blink.png");
    loadImg(this.img.torso, "./torso.png");
    loadImg(this.img.upperArm, "./upper_arm_L.png", "./upper_arm.png");
    loadImg(this.img.lowerArm, "./lower_arm_L.png", "./lower_arm.png");
    loadImg(this.img.palm, "./L_palm.png", "./hand.png");
    loadImg(this.img.fist, "./fist.png");
    loadImg(this.img.thumb, "./L_thumb.png");
    loadImg(this.img.index, "./L_index.png", "./finger_1.png");
    loadImg(this.img.middle, "./L_middle.png", "./finger_2.png");
    loadImg(this.img.ring, "./L_ring.png", "./finger_3.png");
    loadImg(this.img.pinky, "./L_pinky.png", "./finger_4.png");

    this._idleRAF = null;
    this._inClip = false;
    this._time = 0;
    this._lastRH = true;
    this._lastLH = true;
    this._lastIdleDraw = 0;
    this.enableIdle = true;

    this.lastPose = this.makeIdleFrame();
  }

  makeIdleFrame() {
    const pts = Array.from({ length: 58 }, () => [0, 0]);
    pts[42] = [0.64, 0.53]; pts[43] = [0.36, 0.53];
    pts[44] = [0.69, 0.69]; pts[45] = [0.31, 0.69];
    pts[46] = [0.67, 0.80]; pts[47] = [0.33, 0.80];
    pts[48] = [0.50, 0.28]; pts[49] = [0.50, 0.46];
    pts[50] = [0.43, 0.38]; pts[51] = [0.57, 0.38];
    pts[52] = [0.466, 0.36]; pts[53] = [0.534, 0.36];
    pts[54] = [0.466, 0.339]; pts[55] = [0.534, 0.339];
    pts[56] = [0.50, 0.42]; pts[57] = [0.50, 0.423];

    const fillRestingHand = (baseIdx, wx, wy, dirX) => {
      pts[baseIdx + 0] = [wx, wy];
      pts[baseIdx + 1] = [wx - dirX * 0.015, wy + 0.020];
      pts[baseIdx + 2] = [wx - dirX * 0.028, wy + 0.036];
      pts[baseIdx + 3] = [wx - dirX * 0.036, wy + 0.052];
      pts[baseIdx + 4] = [wx - dirX * 0.042, wy + 0.068];
      pts[baseIdx + 5] = [wx - dirX * 0.015, wy + 0.058];
      pts[baseIdx + 6] = [wx - dirX * 0.018, wy + 0.082];
      pts[baseIdx + 7] = [wx - dirX * 0.019, wy + 0.100];
      pts[baseIdx + 8] = [wx - dirX * 0.020, wy + 0.114];
      pts[baseIdx + 9] = [wx - dirX * 0.002, wy + 0.062];
      pts[baseIdx + 10] = [wx - dirX * 0.002, wy + 0.090];
      pts[baseIdx + 11] = [wx - dirX * 0.002, wy + 0.110];
      pts[baseIdx + 12] = [wx - dirX * 0.002, wy + 0.125];
      pts[baseIdx + 13] = [wx + dirX * 0.012, wy + 0.058];
      pts[baseIdx + 14] = [wx + dirX * 0.014, wy + 0.084];
      pts[baseIdx + 15] = [wx + dirX * 0.015, wy + 0.102];
      pts[baseIdx + 16] = [wx + dirX * 0.016, wy + 0.116];
      pts[baseIdx + 17] = [wx + dirX * 0.024, wy + 0.050];
      pts[baseIdx + 18] = [wx + dirX * 0.027, wy + 0.070];
      pts[baseIdx + 19] = [wx + dirX * 0.029, wy + 0.084];
      pts[baseIdx + 20] = [wx + dirX * 0.030, wy + 0.096];
    };

    fillRestingHand(0, 0.33, 0.80, 1);
    fillRestingHand(21, 0.67, 0.80, -1);
    return pts;
  }

  blendFrames(f1, f2, t, smooth = true) {
    const clamped = Math.max(0, Math.min(1, t));
    const e = smooth ? clamped * clamped * (3 - 2 * clamped) : clamped;
    const out = new Array(58);
    for (let i = 0; i < 58; i++) {
      const a = f1[i], b = f2[i];
      const aOk = Math.abs(a[0]) + Math.abs(a[1]) > 0.001;
      const bOk = Math.abs(b[0]) + Math.abs(b[1]) > 0.001;
      if (aOk && bOk) out[i] = [a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e];
      else out[i] = e < 0.5 ? a : b;
    }
    return out;
  }

  _isValidPt(pt) { return pt && (Math.abs(pt[0]) + Math.abs(pt[1]) > 0.001); }

  _lerpAngle(current, target, alpha = 0.15) {
    if (current === null || current === undefined || Number.isNaN(current)) return target;
    const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
    return current + diff * alpha;
  }

  _updatePhysics(targets) {
    if (!this._phys) { this._phys = { ...targets }; return this._phys; }
    for (const key in targets) {
      this._phys[key] = this._lerpAngle(this._phys[key], targets[key], 0.15);
    }
    return this._phys;
  }

  _isBlinking(nowMs) {
    if (nowMs >= this._nextBlinkAt) {
      this._blinkUntil = nowMs + 150;
      this._nextBlinkAt = nowMs + 3000 + Math.random() * 2000;
    }
    return nowMs < this._blinkUntil;
  }

  drawFrame(pts, rhValid, lhValid, time) {
    const ctx = this.ctx;
    this._lastRH = rhValid !== false;
    this._lastLH = lhValid !== false;

    ctx.clearRect(0, 0, this.w, this.h);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(0, 0, this.w, this.h);

    if (!this.isLoaded || !pts || pts.length < 58) return;

    const P = pts.map(p => [p[0] * this.w, p[1] * this.h]);
    const lSh = P[42], rSh = P[43];
    const midShX = (lSh[0] + rSh[0]) / 2;
    const midShY = (lSh[1] + rSh[1]) / 2;
    const shDist = Math.hypot(lSh[0] - rSh[0], lSh[1] - rSh[1]) || 178;
    const globalScale = shDist / 160;

    // --- FIXED PROPORTIONS (NO RUBBER STRETCHING) ---
    const fixedUpperLen = 115 * globalScale;
    const fixedLowerLen = 105 * globalScale;
    const upperArmW = 55 * globalScale;
    const lowerArmW = 50 * globalScale;
    const handW = 75 * globalScale;
    const headW = 130 * globalScale;
    const torsoW = 220 * globalScale;

    const torsoH = torsoW * (this.crop.torso.sh / this.crop.torso.sw);
    const headH = headW * (this.crop.head.sh / this.crop.head.sw);

    const rawShAngle = Math.atan2(lSh[1] - rSh[1], lSh[0] - rSh[0]);
    const targetShAngle = Math.max(-0.25, Math.min(0.25, rawShAngle));
    const targetHeadAngle = Math.atan2(P[53][1] - P[52][1], P[53][0] - P[52][0]);

    const rHandOk = Boolean(rhValid && this._isValidPt(pts[0]));
    const lHandOk = Boolean(lhValid && this._isValidPt(pts[21]));

    let rTargetWrist = P[47];
    let rUseHandPts = false;
    if (rHandOk) {
      const diff = this._isValidPt(pts[47]) ? Math.hypot(P[0][0] - P[47][0], P[0][1] - P[47][1]) : 0;
      if (diff < shDist * 0.6) { rTargetWrist = P[0]; rUseHandPts = true; }
    }

    let lTargetWrist = P[46];
    let lUseHandPts = false;
    if (lHandOk) {
      const diff = this._isValidPt(pts[46]) ? Math.hypot(P[21][0] - P[46][0], P[21][1] - P[46][1]) : 0;
      if (diff < shDist * 0.6) { lTargetWrist = P[21]; lUseHandPts = true; }
    }

    // Calculate Angles based on target wrist positions
    const targetRUpperAngle = Math.atan2(P[45][1] - rSh[1], P[45][0] - rSh[0]);
    const targetRLowerAngle = Math.atan2(rTargetWrist[1] - P[45][1], rTargetWrist[0] - P[45][0]);
    const targetLUpperAngle = Math.atan2(P[44][1] - lSh[1], P[44][0] - lSh[0]);
    const targetLLowerAngle = Math.atan2(lTargetWrist[1] - P[44][1], lTargetWrist[0] - P[44][0]);

    const getHandTargetAngle = (wristPt, knucklePt, lowerAngle, hasKnuckle) => {
      if (hasKnuckle) {
        const dx = knucklePt[0] - wristPt[0];
        const dy = knucklePt[1] - wristPt[1];
        if (Math.hypot(dx, dy) > 4) return Math.atan2(dy, dx);
      }
      return lowerAngle;
    };

    const targetRHandAngle = getHandTargetAngle(rTargetWrist, P[9], targetRLowerAngle, rUseHandPts && this._isValidPt(pts[9]));
    const targetLHandAngle = getHandTargetAngle(lTargetWrist, P[30], targetLLowerAngle, lUseHandPts && this._isValidPt(pts[30]));

    const phys = this._updatePhysics({
      shAngle: targetShAngle, headAngle: targetHeadAngle,
      rUpperAngle: targetRUpperAngle, rLowerAngle: targetRLowerAngle,
      lUpperAngle: targetLUpperAngle, lLowerAngle: targetLLowerAngle,
      rHandAngle: targetRHandAngle, lHandAngle: targetLHandAngle
    });

    // --- FORWARD KINEMATICS (Locked lengths to prevent squishing) ---
    const rElbow = [rSh[0] + Math.cos(phys.rUpperAngle) * fixedUpperLen, rSh[1] + Math.sin(phys.rUpperAngle) * fixedUpperLen];
    const rWrist = [rElbow[0] + Math.cos(phys.rLowerAngle) * fixedLowerLen, rElbow[1] + Math.sin(phys.rLowerAngle) * fixedLowerLen];

    const lElbow = [lSh[0] + Math.cos(phys.lUpperAngle) * fixedUpperLen, lSh[1] + Math.sin(phys.lUpperAngle) * fixedUpperLen];
    const lWrist = [lElbow[0] + Math.cos(phys.lLowerAngle) * fixedLowerLen, lElbow[1] + Math.sin(phys.lLowerAngle) * fixedLowerLen];

    const breathY = (time === 0) ? 0 : Math.sin(Date.now() / 500) * 2;
    ctx.save();
    ctx.translate(0, breathY);

    // LAYER 1: UPPER_ARM
    const drawUpperArm = (startPt, angle, flipX) => {
      const img = this.img.upperArm; const c = this.crop.upperArm;
      if (!img.complete || img.width === 0) return;
      const topOverlap = upperArmW * 0.22; const botBallOverlap = upperArmW * 0.40;
      ctx.save();
      ctx.translate(startPt[0], startPt[1]);
      ctx.rotate(angle - Math.PI / 2);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, -upperArmW / 2, -topOverlap, upperArmW, fixedUpperLen + topOverlap + botBallOverlap);
      ctx.restore();
    };
    drawUpperArm(rSh, phys.rUpperAngle, false);
    drawUpperArm(lSh, phys.lUpperAngle, true);

    // LAYER 2: TORSO
    if (this.img.torso.complete && this.img.torso.width > 0) {
      const c = this.crop.torso;
      ctx.save();
      ctx.translate(midShX, midShY);
      ctx.rotate(phys.shAngle);
      ctx.drawImage(this.img.torso, c.sx, c.sy, c.sw, c.sh, -torsoW / 2, -torsoH * 0.112, torsoW, torsoH);
      ctx.restore();
    }

    // LAYER 3: HEAD
    const useBlink = this._isBlinking(Date.now()) && this.img.headBlink.complete && this.img.headBlink.width > 0;
    const headImg = useBlink ? this.img.headBlink : this.img.head;
    if (headImg.complete && headImg.width > 0) {
      const c = this.crop.head;
      const eyeX = (P[52][0] + P[53][0]) / 2;
      const eyeY = (P[52][1] + P[53][1]) / 2;
      const minNeckAnchorY = midShY - headH * 0.52;
      const anchorY = Math.max(eyeY, minNeckAnchorY);

      ctx.save();
      ctx.translate(eyeX, anchorY);
      ctx.rotate(phys.headAngle);
      ctx.drawImage(headImg, c.sx, c.sy, c.sw, c.sh, -headW / 2, -headH * 0.44, headW, headH);

      // Talking
      const mouthOpenPx = (this._isValidPt(pts[56]) && this._isValidPt(pts[57])) ? Math.abs(P[57][1] - P[56][1]) : 0;
      if (mouthOpenPx > 5) {
        const scaleY = headH / c.sh;
        const mouthLocalY = -headH * 0.44 + (1274 - c.sy) * scaleY;
        const openScale = Math.min(1, (mouthOpenPx - 5) / 10);
        const mW = headW * (0.105 + 0.025 * openScale);
        const mH = headH * (0.018 + 0.032 * openScale);

        ctx.fillStyle = "#d48e65";
        ctx.beginPath(); ctx.ellipse(0, mouthLocalY, headW * 0.175, headH * 0.026, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(0, mouthLocalY, mW, mH, 0, 0, Math.PI * 2); ctx.fillStyle = "#8b2626"; ctx.fill();
        ctx.save(); ctx.clip();
        ctx.fillStyle = "#ffffff"; ctx.fillRect(-mW * 0.72, mouthLocalY - mH, mW * 1.44, mH * 0.48);
        ctx.restore();
        ctx.strokeStyle = "#693222"; ctx.lineWidth = Math.max(1.3, headW * 0.013); ctx.stroke();
      }
      ctx.restore();
    }

    // LAYER 4: LOWER_ARM
    const drawLowerArm = (elbowPt, angle, flipX) => {
      const img = this.img.lowerArm; const c = this.crop.lowerArm;
      if (!img.complete || img.width === 0) return;
      const topBallOverlap = lowerArmW * 0.42;
      ctx.save();
      ctx.translate(elbowPt[0], elbowPt[1]);
      ctx.rotate(angle - Math.PI / 2);
      if (flipX) ctx.scale(-1, 1);
      ctx.drawImage(img, c.sx, c.sy, c.sw, c.sh, -lowerArmW / 2, -topBallOverlap, lowerArmW, fixedLowerLen + topBallOverlap);
      ctx.restore();
    };
    drawLowerArm(rElbow, phys.rLowerAngle, false);
    drawLowerArm(lElbow, phys.lLowerAngle, true);

    // LAYER 5 & 6: HANDS & FINGERS
    const drawHandAndFingers = (wristPt, handAngle, baseIdx, useLandmarks, flipX) => {
      if (!this.img.palm.complete || this.img.palm.width === 0) return;
      const cp = this.crop.palm;
      const palmW = handW;
      const palmH = palmW * (cp.sh / cp.sw);
      const palmDx = -palmW * 0.550;
      const palmDy = -palmH * 0.94;

      const distToMcp = (useLandmarks && this._isValidPt(pts[baseIdx + 9])) ? Math.hypot(P[baseIdx + 9][0] - wristPt[0], P[baseIdx + 9][1] - wristPt[1]) : 0;
      const distToMidTip = (useLandmarks && this._isValidPt(pts[baseIdx + 12])) ? Math.hypot(P[baseIdx + 12][0] - wristPt[0], P[baseIdx + 12][1] - wristPt[1]) : 0;

      const fingerDefs = [
        { key: "thumb",  img: this.img.thumb,  crop: this.crop.thumb,  mcp: 2,  pip: 3,  tip: 4,  kx: -0.39, ky: -0.57, lenRatio: 0.44, natAng: -0.62, baseInset: 0.22 },
        { key: "index",  img: this.img.index,  crop: this.crop.index,  mcp: 5,  pip: 6,  tip: 8,  kx: -0.21, ky: -0.86, lenRatio: 0.64, natAng: -0.14, baseInset: 0.14 },
        { key: "middle", img: this.img.middle, crop: this.crop.middle, mcp: 9,  pip: 10, tip: 12, kx: -0.01, ky: -0.89, lenRatio: 0.72, natAng:  0.01, baseInset: 0.14 },
        { key: "ring",   img: this.img.ring,   crop: this.crop.ring,   mcp: 13, pip: 14, tip: 16, kx:  0.17, ky: -0.86, lenRatio: 0.64, natAng:  0.14, baseInset: 0.14 },
        { key: "pinky",  img: this.img.pinky,  crop: this.crop.pinky,  mcp: 17, pip: 18, tip: 20, kx:  0.34, ky: -0.77, lenRatio: 0.50, natAng:  0.26, baseInset: 0.14 }
      ];

      const isFingerOpen = (fd) => {
        if (!useLandmarks || distToMcp < 4) return true;
        if (!this._isValidPt(pts[baseIdx + fd.mcp]) || !this._isValidPt(pts[baseIdx + fd.tip])) return true;
        const dTip = Math.hypot(P[baseIdx + fd.tip][0] - wristPt[0], P[baseIdx + fd.tip][1] - wristPt[1]);
        const dMcp = Math.hypot(P[baseIdx + fd.mcp][0] - wristPt[0], P[baseIdx + fd.mcp][1] - wristPt[1]);
        const thresh = fd.key === "thumb" ? 1.32 : 1.52;
        return dTip >= dMcp * thresh;
      };

      const isClosedFist = useLandmarks && distToMcp > 4 && distToMidTip > 1 && distToMidTip < distToMcp * 1.4 && fingerDefs.slice(1).every(fd => !isFingerOpen(fd));

      const toLocalAngle = (fromPt, toPt) => {
        const dx = toPt[0] - fromPt[0]; const dy = toPt[1] - fromPt[1];
        if (Math.hypot(dx, dy) < 1.5) return null;
        const rotBack = -(handAngle + Math.PI / 2);
        const cosR = Math.cos(rotBack), sinR = Math.sin(rotBack);
        let lx = dx * cosR - dy * sinR;
        const ly = dx * sinR + dy * cosR;
        if (flipX) lx = -lx;
        return Math.atan2(ly, lx) + Math.PI / 2;
      };

      ctx.save();
      ctx.translate(wristPt[0], wristPt[1]);
      ctx.rotate(handAngle + Math.PI / 2);
      if (flipX) ctx.scale(-1, 1);

      if (isClosedFist && this.img.fist.complete && this.img.fist.width > 0) {
        // Draw solid fist if closed
        ctx.drawImage(this.img.fist, 0, 0, this.img.fist.width, this.img.fist.height, palmDx, palmDy, palmW, palmH);
      } else {
        // Draw open palm base
        ctx.drawImage(this.img.palm, cp.sx, cp.sy, cp.sw, cp.sh, palmDx, palmDy, palmW, palmH);

        // Draw individual fingers
        for (const fd of fingerDefs) {
          if (!fd.img.complete || fd.img.width === 0) continue;
          const cf = fd.crop;
          const open = isFingerOpen(fd);
          const kx = fd.kx * palmW;
          const ky = fd.ky * palmH;
          const fullH = palmH * fd.lenRatio;
          const fullW = fullH * (cf.sw / cf.sh);

          let rot = fd.natAng;
          if (useLandmarks && this._isValidPt(pts[baseIdx + fd.mcp])) {
            const targetIdx = open ? fd.tip : fd.pip;
            if (this._isValidPt(pts[baseIdx + targetIdx])) {
              const ang = toLocalAngle(P[baseIdx + fd.mcp], P[baseIdx + targetIdx]);
              if (ang !== null) {
                const diff = Math.atan2(Math.sin(ang - fd.natAng), Math.cos(ang - fd.natAng));
                const maxSpread = fd.key === "thumb" ? 0.95 : 0.55;
                rot = fd.natAng + Math.max(-maxSpread, Math.min(maxSpread, diff));
              }
            }
          }

          if (open || fd.key === "thumb") {
            const scale = (fd.key === "thumb" && !open) ? 0.85 : 1.0;
            const fH = fullH * scale; const fW = fullW * scale;
            ctx.save();
            ctx.translate(kx, ky);
            ctx.rotate(rot);
            ctx.drawImage(fd.img, cf.sx, cf.sy, cf.sw, cf.sh, -fW / 2, -fH * (1 - fd.baseInset), fW, fH);
            ctx.restore();

            ctx.fillStyle = this.knuckleSkinColor;
            ctx.beginPath(); ctx.arc(kx, ky, fW * 0.28, 0, Math.PI * 2); ctx.fill();
          } else {
            const fH = fullH * 0.45; const fW = fH * (cf.sw / cf.sh) * 1.25;
            ctx.save();
            ctx.translate(kx, ky + palmH * 0.02);
            ctx.rotate(Math.PI + fd.natAng * 0.35);
            ctx.drawImage(fd.img, cf.sx, cf.sy, cf.sw, cf.sh * 0.68, -fW / 2, -fH * 0.85, fW, fH);
            ctx.restore();

            ctx.fillStyle = this.knuckleSkinColor;
            ctx.beginPath(); ctx.arc(kx, ky + palmH * 0.01, fW * 0.30, 0, Math.PI * 2); ctx.fill();
          }
        }
      }
      ctx.restore();
    };

    drawHandAndFingers(rWrist, phys.rHandAngle, 0, rUseHandPts, false);
    drawHandAndFingers(lWrist, phys.lHandAngle, 21, lUseHandPts, true);
    ctx.restore();
  }

  _startIdle() {
    if (!this.enableIdle || this._idleRAF || this._inClip) return;
    const loop = (now) => {
      if (this._inClip || this.isPlaying) { this._idleRAF = null; return; }
      if (!this._lastIdleDraw || now - this._lastIdleDraw > 33) {
        this._time += 0.033;
        this.drawFrame(this.lastPose, true, true, this._time);
        this._lastIdleDraw = now;
      }
      this._idleRAF = requestAnimationFrame(loop);
    };
    this._idleRAF = requestAnimationFrame(loop);
  }

  _stopIdle() { if (this._idleRAF) { cancelAnimationFrame(this._idleRAF); this._idleRAF = null; } }

  stop() {
    this.isPlaying = false; this._inClip = false; this._phys = null;
    if (this.rafId) { cancelAnimationFrame(this.rafId); this.rafId = null; }
    this._stopIdle();
  }

  playClip(clip) {
    return new Promise((resolve) => {
      if (!this.isPlaying) return resolve();
      this._inClip = true; this._stopIdle();
      const frames = clip.frames; const rv = clip.rh_valid || []; const lv = clip.lh_valid || []; const N = frames.length;
      const startPose = this.lastPose; const firstPose = frames[0];
      const blendMs = 220 / this.speed; const frameMs = (1000 / (clip.fps || 24)) / this.speed;
      const startTime = performance.now();
      const finish = () => { this._inClip = false; this._startIdle(); resolve(); };

      const step = (now) => {
        if (!this.isPlaying) return finish();
        const elapsed = now - startTime; this._time += 0.016;
        if (elapsed < blendMs) {
          const t = elapsed / blendMs;
          this.drawFrame(this.blendFrames(startPose, firstPose, t, true), rv[0], lv[0], this._time);
          this.rafId = requestAnimationFrame(step); return;
        }
        const ft = (elapsed - blendMs) / frameMs;
        if (ft >= N - 1) { this.lastPose = frames[N - 1]; this.drawFrame(this.lastPose, rv[N - 1], lv[N - 1], this._time); return finish(); }
        const i0 = Math.floor(ft); const frac = ft - i0;
        this.lastPose = this.blendFrames(frames[i0], frames[i0 + 1], frac, true);
        this.drawFrame(this.lastPose, rv[i0], lv[i0], this._time);
        this.rafId = requestAnimationFrame(step);
      };
      this.rafId = requestAnimationFrame(step);
    });
  }

  returnToIdle() {
    this.lastPose = this.makeIdleFrame();
    this.drawFrame(this.lastPose, true, true, this._time);
    if (!this.isPlaying) this._startIdle();
  }
}