import React, { useEffect, useRef } from 'react';
import { CAKE_FLAVORS, CakeFlavorId, CandleState } from '../types/cake';

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  life: number;
  maxLife: number;
  swayOffset: number;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  rotation: number;
  vRot: number;
  alpha: number;
}

interface WindStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface Sprinkle {
  dx: number; // -1..1 relative to cake width
  dy: number; // -1..1 relative to top ellipse height
  angle: number;
  colorIdx: number;
}

interface CakeCanvasProps {
  candleCount: number;
  flavorId: CakeFlavorId;
  blowIntensity: number; // 0..1 combined mic + manual blow
  relightToken: number;
  onLitCountChange: (litCount: number) => void;
  onCandleSnuffed: (remainingCount: number) => void;
  onCandleToggled: (lit: boolean) => void;
  onAllExtinguished: () => void;
}

const STATIC_SPRINKLES: Sprinkle[] = Array.from({ length: 28 }, (_, i) => {
  const angle = (i * 137.5 * Math.PI) / 180;
  const r = 0.22 + ((i * 29) % 68) / 100;
  return {
    dx: Math.cos(angle) * r,
    dy: Math.sin(angle) * r * 0.72,
    angle: (i * 47) % Math.PI,
    colorIdx: i % 4,
  };
});

function buildCandles(count: number, flavorId: CakeFlavorId): CandleState[] {
  const flavor = CAKE_FLAVORS[flavorId];
  const candles: CandleState[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    let xRatio = 0;
    let yOffset = 0;

    if (count === 1) {
      xRatio = 0;
      yOffset = 0;
    } else if (count <= 5) {
      const t = i / (count - 1);
      xRatio = (t - 0.5) * 0.72;
      yOffset = Math.cos((t - 0.5) * Math.PI) * 0.18;
    } else if (count <= 12) {
      const backCount = Math.ceil(count / 2);
      const isBack = i < backCount;
      if (isBack) {
        const t = backCount === 1 ? 0.5 : i / (backCount - 1);
        xRatio = (t - 0.5) * 0.74;
        yOffset = -0.35 + Math.cos((t - 0.5) * Math.PI) * 0.1;
      } else {
        const frontCount = count - backCount;
        const j = i - backCount;
        const t = frontCount === 1 ? 0.5 : j / (frontCount - 1);
        xRatio = (t - 0.5) * 0.66;
        yOffset = 0.25 + Math.cos((t - 0.5) * Math.PI) * 0.14;
      }
    } else {
      // Phyllotaxis spiral strictly inside the elliptical frosting top (0.82x radius margin)
      const r = 0.94 * Math.sqrt((i + 0.5) / count);
      const theta = i * goldenAngle;
      // xRatio is multiplied by cakeWidth * 0.82 (= 1.64 * halfW), so 0.5 keeps x strictly inside 0.82 * halfW
      xRatio = Math.cos(theta) * r * 0.5;
      yOffset = Math.sin(theta) * r * 0.82;
    }

    // Natural variance in candle resistance so progressive blowing extinguishes waves of candles
    const centerBias = 1 - Math.abs(xRatio) * 0.35;
    const pseudoRand = ((i * 73 + 19) % 100) / 100;
    const resistance = 0.55 + pseudoRand * 0.72 + (1 - centerBias) * 0.24;

    candles.push({
      id: i,
      xRatio,
      yOffset,
      height: count > 20 ? 0.8 + ((i * 17) % 24) / 100 : 0.92 + ((i * 17) % 16) / 100,
      color: flavor.candlePalette[i % flavor.candlePalette.length],
      stripeColor: '#ffffff',
      lit: true,
      health: 1,
      resistance,
      tilt: 0,
      ember: 0,
      phase: i * 1.37,
    });
  }

  // Sort back-to-front so overlapping candles render with proper 2.5D depth
  candles.sort((a, b) => a.yOffset - b.yOffset);
  return candles;
}

export const CakeCanvas: React.FC<CakeCanvasProps> = ({
  candleCount,
  flavorId,
  blowIntensity,
  relightToken,
  onLitCountChange,
  onCandleSnuffed,
  onCandleToggled,
  onAllExtinguished,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const blowRef = useRef(blowIntensity);
  const flavorRef = useRef(flavorId);
  const candlesRef = useRef<CandleState[]>(buildCandles(candleCount, flavorId));
  const smokeRef = useRef<SmokeParticle[]>([]);
  const confettiRef = useRef<ConfettiPiece[]>([]);
  const windStreaksRef = useRef<WindStreak[]>([]);
  const celebratedRef = useRef(false);
  const candleScreenPositionsRef = useRef<Array<{ id: number; x: number; y: number; topY: number }>>([]);

  const callbacksRef = useRef({
    onLitCountChange,
    onCandleSnuffed,
    onCandleToggled,
    onAllExtinguished,
  });

  useEffect(() => {
    callbacksRef.current = {
      onLitCountChange,
      onCandleSnuffed,
      onCandleToggled,
      onAllExtinguished,
    };
  }, [onLitCountChange, onCandleSnuffed, onCandleToggled, onAllExtinguished]);

  useEffect(() => {
    blowRef.current = blowIntensity;
  }, [blowIntensity]);

  useEffect(() => {
    flavorRef.current = flavorId;
    const flavor = CAKE_FLAVORS[flavorId];
    candlesRef.current.forEach((c, idx) => {
      c.color = flavor.candlePalette[idx % flavor.candlePalette.length];
    });
  }, [flavorId]);

  // Rebuild candles when count or relightToken changes
  useEffect(() => {
    candlesRef.current = buildCandles(candleCount, flavorRef.current);
    smokeRef.current = [];
    confettiRef.current = [];
    celebratedRef.current = false;
    callbacksRef.current.onLitCountChange(candleCount);
  }, [candleCount, relightToken]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let resizeRafId = 0;

    const resize = () => {
      if (!container || !canvas) return;
      const nextWidth = container.clientWidth;
      const nextHeight = container.clientHeight;
      if (nextWidth <= 0 || nextHeight <= 0) return;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(nextWidth * nextDpr));
      const targetH = Math.max(1, Math.floor(nextHeight * nextDpr));
      if (
        nextWidth === width &&
        nextHeight === height &&
        nextDpr === dpr &&
        canvas.width === targetW &&
        canvas.height === targetH
      ) {
        return;
      }
      width = nextWidth;
      height = nextHeight;
      dpr = nextDpr;
      canvas.width = targetW;
      canvas.height = targetH;
    };

    resize();
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(resizeRafId);
      resizeRafId = requestAnimationFrame(resize);
    });
    observer.observe(container);

    let lastTime = performance.now();
    let rafId = 0;

    const spawnSmoke = (x: number, y: number, count = 12) => {
      const maxSmoke = 220;
      const budget = Math.max(0, maxSmoke - smokeRef.current.length);
      const actualCount = Math.min(count, budget);
      for (let i = 0; i < actualCount; i++) {
        smokeRef.current.push({
          x: x + (Math.random() - 0.5) * 4,
          y: y - i * 1.5,
          vx: (Math.random() - 0.3) * 18 + blowRef.current * 45,
          vy: -24 - Math.random() * 24,
          radius: 3 + Math.random() * 5,
          alpha: 0.45 + Math.random() * 0.25,
          life: 0,
          maxLife: 1.4 + Math.random() * 1.1,
          swayOffset: Math.random() * Math.PI * 2,
        });
      }
    };

    const spawnConfetti = (cx: number, cy: number) => {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduced) return;
      const colors = ['#ffd166', '#ff6b8b', '#9bf6ff', '#a0e7e5', '#ffafcc', '#caffbf', '#ffffff'];
      for (let i = 0; i < 120; i++) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.15;
        const speed = 190 + Math.random() * 340;
        confettiRef.current.push({
          x: cx + (Math.random() - 0.5) * 180,
          y: cy - 20 + (Math.random() - 0.5) * 50,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 5 + Math.random() * 7,
          color: colors[i % colors.length],
          rotation: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 10,
          alpha: 1,
        });
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      const candles = candlesRef.current;
      const blow = blowRef.current;
      const flavor = CAKE_FLAVORS[flavorRef.current];

      // Responsive cake geometry: guarantee tallest flame through pedestal base foot + shadow fit inside canvas
      const denseLayout = candles.length > 12;
      const cakeWidth = Math.max(130, Math.min(width * 0.72, (height - 18) / 1.48, 420));
      const cakeHeight = cakeWidth * (denseLayout ? 0.4 : 0.43);
      const topEllipseRy = cakeWidth * (denseLayout ? 0.19 : 0.155);
      const cx = width / 2;
      const cakeTopY = height * 0.5 - cakeWidth * (denseLayout ? 0.21 : 0.19);
      const cakeBottomY = cakeTopY + cakeHeight;

      // Update candle physics
      let litCount = 0;
      let anySnuffedThisFrame = false;

      for (const c of candles) {
        if (c.lit) {
          // Proportional blow decay: gentle breeze tilts & weakens; sustained blow puts them out effortlessly
          if (blow > 0.08) {
            const effectiveForce = 0.25 + Math.pow(blow, 1.1) * 2.55;
            c.health = Math.max(0, c.health - (effectiveForce / c.resistance) * dt);
          } else {
            // Flame recovers slowly if user pauses blowing before candle goes out
            c.health = Math.min(1, c.health + 0.38 * dt);
          }

          const targetTilt = blow * (0.85 + Math.sin(t * 24 + c.phase) * 0.18);
          c.tilt += (targetTilt - c.tilt) * Math.min(1, dt * 14);

          if (c.health <= 0.01) {
            c.lit = false;
            c.health = 0;
            c.ember = 1;
            anySnuffedThisFrame = true;

            const candleX = cx + c.xRatio * (cakeWidth * 0.82);
            const candleBaseY = cakeTopY + c.yOffset * topEllipseRy;
            const candlePixelH = cakeHeight * (candles.length > 20 ? 0.48 : 0.56) * c.height;
            spawnSmoke(candleX, candleBaseY - candlePixelH - 6, candles.length > 20 ? 4 : 14);
          } else {
            litCount++;
          }
        } else {
          if (c.ember > 0) {
            c.ember = Math.max(0, c.ember - dt * 0.55);
            if (Math.random() < (candles.length > 20 ? 0.06 : 0.18)) {
              const candleX = cx + c.xRatio * (cakeWidth * 0.82);
              const candleBaseY = cakeTopY + c.yOffset * topEllipseRy;
              const candlePixelH = cakeHeight * (candles.length > 20 ? 0.48 : 0.56) * c.height;
              spawnSmoke(candleX, candleBaseY - candlePixelH - 5, 1);
            }
          }
        }
      }

      if (anySnuffedThisFrame) {
        callbacksRef.current.onLitCountChange(litCount);
        callbacksRef.current.onCandleSnuffed(litCount);
        if (litCount === 0 && !celebratedRef.current) {
          celebratedRef.current = true;
          spawnConfetti(cx, cakeTopY - cakeHeight * 0.45);
          callbacksRef.current.onAllExtinguished();
        }
      }

      // Compute average flame brightness for dynamic room illumination
      const totalFlamePower = candles.reduce(
        (acc, c) => acc + (c.lit ? c.health * (1 - blow * 0.35) : 0),
        0
      );
      const roomLightRatio = candles.length > 0 ? totalFlamePower / candles.length : 0;

      // Clear & transform for HiDPI
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // 1. Dynamic warm candlelit room glow
      const ambientAlpha = 0.06 + roomLightRatio * 0.34;
      const roomGlow = ctx.createRadialGradient(
        cx,
        cakeTopY - cakeHeight * 0.35,
        10,
        cx,
        cakeTopY - cakeHeight * 0.1,
        Math.max(width, height) * 0.68
      );
      roomGlow.addColorStop(0, `rgba(255, 186, 92, ${ambientAlpha})`);
      roomGlow.addColorStop(0.42, `rgba(219, 108, 62, ${ambientAlpha * 0.42})`);
      roomGlow.addColorStop(1, 'rgba(20, 15, 23, 0)');
      ctx.fillStyle = roomGlow;
      ctx.fillRect(0, 0, width, height);

      // 2. Pedestal Cake Stand
      const plateRx = cakeWidth * 0.62;
      const plateRy = topEllipseRy * 1.15;
      const plateY = cakeBottomY + 6;

      // Table shadow under stand
      const shadowGrad = ctx.createRadialGradient(
        cx,
        plateY + plateRy * 1.55,
        plateRx * 0.15,
        cx,
        plateY + plateRy * 1.55,
        plateRx * 1.05
      );
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.58)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.ellipse(cx, plateY + plateRy * 1.55, plateRx * 1.05, plateRy * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pedestal stem
      ctx.fillStyle = '#d8cec4';
      ctx.beginPath();
      ctx.moveTo(cx - cakeWidth * 0.12, plateY + plateRy * 0.4);
      ctx.quadraticCurveTo(cx - cakeWidth * 0.08, plateY + plateRy * 1.2, cx - cakeWidth * 0.24, plateY + plateRy * 1.55);
      ctx.lineTo(cx + cakeWidth * 0.24, plateY + plateRy * 1.55);
      ctx.quadraticCurveTo(cx + cakeWidth * 0.08, plateY + plateRy * 1.2, cx + cakeWidth * 0.12, plateY + plateRy * 0.4);
      ctx.closePath();
      ctx.fill();

      // Pedestal base foot
      ctx.fillStyle = '#ece3da';
      ctx.beginPath();
      ctx.ellipse(cx, plateY + plateRy * 1.55, cakeWidth * 0.25, plateRy * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      // Plate underside rim
      ctx.fillStyle = '#cbbeb3';
      ctx.beginPath();
      ctx.ellipse(cx, plateY + 6, plateRx, plateRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Plate top surface
      const plateGrad = ctx.createLinearGradient(cx - plateRx, plateY, cx + plateRx, plateY);
      plateGrad.addColorStop(0, '#e3d9cf');
      plateGrad.addColorStop(0.5, '#fcf8f4');
      plateGrad.addColorStop(1, '#d7ccc2');
      ctx.fillStyle = plateGrad;
      ctx.beginPath();
      ctx.ellipse(cx, plateY, plateRx, plateRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // 3. Cake Body (Cylinder + curved bottom)
      const halfW = cakeWidth / 2;
      const bodyGrad = ctx.createLinearGradient(cx - halfW, cakeTopY, cx + halfW, cakeTopY);
      bodyGrad.addColorStop(0, flavor.spongeShade);
      bodyGrad.addColorStop(0.35, flavor.spongeTop);
      bodyGrad.addColorStop(0.72, flavor.spongeBottom);
      bodyGrad.addColorStop(1, flavor.spongeShade);

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, cakeTopY);
      ctx.lineTo(cx - halfW, cakeBottomY);
      ctx.ellipse(cx, cakeBottomY, halfW, topEllipseRy, 0, Math.PI, 0, true);
      ctx.lineTo(cx + halfW, cakeTopY);
      ctx.closePath();
      ctx.fill();

      // Subtle center cream filling stripe around the cake
      ctx.save();
      ctx.strokeStyle = flavor.frostingShadow;
      ctx.lineWidth = Math.max(4, cakeHeight * 0.075);
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      const midY = cakeTopY + cakeHeight * 0.54;
      ctx.ellipse(cx, midY, halfW - 1, topEllipseRy * 0.96, 0, 0.04 * Math.PI, 0.96 * Math.PI);
      ctx.stroke();
      ctx.restore();

      // 4. Frosting Drips hanging over the front edge
      const dripCount = 9;
      ctx.fillStyle = flavor.frostingMain;
      ctx.beginPath();
      ctx.moveTo(cx - halfW, cakeTopY);
      for (let i = 0; i <= dripCount * 4; i++) {
        const u = i / (dripCount * 4); // 0..1 across front arc
        const angle = Math.PI - u * Math.PI;
        const x = cx + Math.cos(angle) * halfW;
        const baseY = cakeTopY + Math.sin(angle) * topEllipseRy;
        const wave = Math.sin(u * Math.PI * dripCount);
        const dripDepth = (0.14 + 0.16 * Math.abs(Math.sin(u * 13.7 + 1.2))) * cakeHeight;
        const y = baseY + Math.max(0, wave) * dripDepth + cakeHeight * 0.06;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(cx + halfW, cakeTopY);
      ctx.closePath();
      ctx.fill();

      // Frosting top ellipse
      const topGrad = ctx.createRadialGradient(
        cx,
        cakeTopY - topEllipseRy * 0.2,
        cakeWidth * 0.06,
        cx,
        cakeTopY,
        halfW
      );
      topGrad.addColorStop(0, flavor.frostingHighlight);
      topGrad.addColorStop(0.7, flavor.frostingMain);
      topGrad.addColorStop(1, flavor.frostingShadow);
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cakeTopY, halfW, topEllipseRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm reflection pool on cake top from lit candles
      if (roomLightRatio > 0.02) {
        const cakeGlow = ctx.createRadialGradient(
          cx,
          cakeTopY,
          4,
          cx,
          cakeTopY,
          halfW * 0.92
        );
        cakeGlow.addColorStop(0, `rgba(255, 198, 98, ${roomLightRatio * 0.34})`);
        cakeGlow.addColorStop(1, 'rgba(255, 180, 70, 0)');
        ctx.fillStyle = cakeGlow;
        ctx.beginPath();
        ctx.ellipse(cx, cakeTopY, halfW, topEllipseRy, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 5. Sprinkles on frosting top
      for (const s of STATIC_SPRINKLES) {
        const sx = cx + s.dx * (halfW * 0.85);
        const sy = cakeTopY + s.dy * (topEllipseRy * 0.85);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(s.angle);
        ctx.fillStyle = flavor.sprinkleColors[s.colorIdx];
        ctx.beginPath();
        ctx.roundRect(-3.5, -1.5, 7, 3, 1.5);
        ctx.fill();
        ctx.restore();
      }

      // 6. Wind Streaks when user blows
      if (blow > 0.14) {
        if (windStreaksRef.current.length < Math.floor(blow * 12)) {
          windStreaksRef.current.push({
            x: cx - cakeWidth * 0.9,
            y: cakeTopY - cakeHeight * (0.2 + Math.random() * 0.9),
            len: 28 + Math.random() * 52,
            speed: 240 + blow * 380,
            alpha: 0.14 + blow * 0.25,
          });
        }
      }
      for (let i = windStreaksRef.current.length - 1; i >= 0; i--) {
        const ws = windStreaksRef.current[i];
        ws.x += ws.speed * dt;
        ws.alpha -= dt * 0.45;
        if (ws.alpha <= 0 || ws.x > cx + cakeWidth) {
          windStreaksRef.current.splice(i, 1);
          continue;
        }
        ctx.strokeStyle = `rgba(226, 240, 255, ${ws.alpha})`;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ws.x, ws.y);
        ctx.lineTo(ws.x + ws.len, ws.y - 3);
        ctx.stroke();
      }

      // 7. Candles + Flames
      const denseMode = candles.length > 20;
      const candleWidth = denseMode
        ? Math.max(4, Math.min(7, cakeWidth / Math.max(24, Math.sqrt(candles.length) * 6.5)))
        : Math.max(8, Math.min(14, cakeWidth / Math.max(10, candleCount * 1.85)));
      const hitboxes: Array<{ id: number; x: number; y: number; topY: number }> = [];

      for (const c of candles) {
        const candleX = cx + c.xRatio * (cakeWidth * 0.82);
        const candleBaseY = cakeTopY + c.yOffset * topEllipseRy;
        const candlePixelH = cakeHeight * (denseMode ? 0.48 : 0.56) * c.height;
        const topY = candleBaseY - candlePixelH;

        hitboxes.push({ id: c.id, x: candleX, y: candleBaseY, topY });

        // Base shadow on frosting
        ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
        ctx.beginPath();
        ctx.ellipse(candleX, candleBaseY + 1, candleWidth * 0.65, denseMode ? 1.6 : 2.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Candle body
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(candleX - candleWidth / 2, topY, candleWidth, candlePixelH, denseMode ? 1.5 : 3);
        ctx.clip();

        ctx.fillStyle = c.color;
        ctx.fillRect(candleX - candleWidth / 2, topY, candleWidth, candlePixelH);

        // Diagonal stripes
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.lineWidth = Math.max(1.2, candleWidth * 0.22);
        for (let sy = -candleWidth; sy < candlePixelH + candleWidth; sy += Math.max(4, candleWidth * 0.95)) {
          ctx.beginPath();
          ctx.moveTo(candleX - candleWidth, topY + sy);
          ctx.lineTo(candleX + candleWidth, topY + sy + candleWidth);
          ctx.stroke();
        }

        if (!denseMode) {
          // 3D cylindrical highlight & shade
          const cShade = ctx.createLinearGradient(
            candleX - candleWidth / 2,
            0,
            candleX + candleWidth / 2,
            0
          );
          cShade.addColorStop(0, 'rgba(255,255,255,0.28)');
          cShade.addColorStop(0.45, 'rgba(255,255,255,0)');
          cShade.addColorStop(1, 'rgba(0,0,0,0.22)');
          ctx.fillStyle = cShade;
          ctx.fillRect(candleX - candleWidth / 2, topY, candleWidth, candlePixelH);
        }
        ctx.restore();

        // Wick
        ctx.strokeStyle = '#2d2320';
        ctx.lineWidth = denseMode ? 1.1 : 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(candleX, topY);
        ctx.lineTo(candleX + c.tilt * 2, topY - (denseMode ? 4 : 6));
        ctx.stroke();

        const wickOffset = denseMode ? 4 : 6;

        // Glowing ember on recently snuffed wick
        if (!c.lit && c.ember > 0.02) {
          ctx.fillStyle = `rgba(255, 110, 30, ${c.ember})`;
          ctx.beginPath();
          ctx.arc(candleX, topY - wickOffset, denseMode ? 1.6 : 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        // Lit Flame
        if (c.lit && c.health > 0.01) {
          const wickTipX = candleX + c.tilt * 2;
          const wickTipY = topY - wickOffset;

          const naturalSway = Math.sin(t * 7.2 + c.phase) * 0.08 + Math.sin(t * 13.5 + c.phase) * 0.04;
          const totalTilt = c.tilt + naturalSway;

          // Shrink flame height proportionally to health and current blow intensity
          const blowSquash = Math.max(0.28, 1 - blow * 0.55);
          const healthScale = 0.35 + c.health * 0.65;
          const flameH = Math.max(denseMode ? 8 : 11, candleWidth * 2.35) * healthScale * blowSquash;
          const flameW = Math.max(denseMode ? 3.4 : 5.5, candleWidth * 0.82) * (0.6 + c.health * 0.4);

          // Flame halo (fast circle fill in dense mode to keep 60fps with 55-100 candles)
          const haloRadius = flameH * (denseMode ? 1.8 : 2.4);
          if (denseMode) {
            ctx.fillStyle = `rgba(255, 185, 70, ${0.18 * c.health})`;
            ctx.beginPath();
            ctx.arc(wickTipX, wickTipY - flameH * 0.45, haloRadius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            const halo = ctx.createRadialGradient(
              wickTipX,
              wickTipY - flameH * 0.45,
              1,
              wickTipX,
              wickTipY - flameH * 0.45,
              haloRadius
            );
            halo.addColorStop(0, `rgba(255, 195, 80, ${0.42 * c.health})`);
            halo.addColorStop(0.5, `rgba(255, 120, 40, ${0.14 * c.health})`);
            halo.addColorStop(1, 'rgba(255, 100, 20, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(wickTipX, wickTipY - flameH * 0.45, haloRadius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Outer flame teardrop
          ctx.save();
          ctx.translate(wickTipX, wickTipY);
          ctx.rotate(totalTilt);

          const flicker = 1 + Math.sin(t * 22 + c.phase) * (0.05 + blow * 0.22);
          const h = flameH * flicker;
          const w = flameW;

          const outerGrad = ctx.createLinearGradient(0, 0, 0, -h);
          outerGrad.addColorStop(0, 'rgba(255, 120, 20, 0.92)');
          outerGrad.addColorStop(0.45, 'rgba(255, 195, 50, 0.96)');
          outerGrad.addColorStop(1, 'rgba(255, 245, 190, 0.98)');

          ctx.fillStyle = outerGrad;
          ctx.beginPath();
          ctx.moveTo(0, 1);
          ctx.bezierCurveTo(-w, -h * 0.22, -w * 0.68, -h * 0.72, 0, -h);
          ctx.bezierCurveTo(w * 0.68, -h * 0.72, w, -h * 0.22, 0, 1);
          ctx.fill();

          // Inner bright blue/white core
          const innerH = h * 0.52;
          const innerW = w * 0.45;
          ctx.fillStyle = 'rgba(255, 252, 230, 0.92)';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.bezierCurveTo(-innerW, -innerH * 0.25, -innerW * 0.55, -innerH * 0.72, 0, -innerH);
          ctx.bezierCurveTo(innerW * 0.55, -innerH * 0.72, innerW, -innerH * 0.25, 0, 0);
          ctx.fill();

          ctx.restore();
        }
      }

      candleScreenPositionsRef.current = hitboxes;

      // 8. Smoke Wisps
      for (let i = smokeRef.current.length - 1; i >= 0; i--) {
        const p = smokeRef.current[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          smokeRef.current.splice(i, 1);
          continue;
        }
        const progress = p.life / p.maxLife;
        p.x += (p.vx + Math.sin(t * 4 + p.swayOffset) * 14 + blow * 35) * dt;
        p.y += p.vy * dt;
        p.radius += dt * 7;
        const alpha = p.alpha * (1 - progress);

        ctx.fillStyle = `rgba(215, 212, 224, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // 9. Celebratory Confetti
      for (let i = confettiRef.current.length - 1; i >= 0; i--) {
        const cf = confettiRef.current[i];
        cf.vy += 320 * dt;
        cf.vx *= 0.99;
        cf.x += cf.vx * dt;
        cf.y += cf.vy * dt;
        cf.rotation += cf.vRot * dt;
        if (cf.y > height + 30) {
          confettiRef.current.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(cf.x, cf.y);
        ctx.rotate(cf.rotation);
        ctx.fillStyle = cf.color;
        ctx.globalAlpha = cf.alpha;
        ctx.fillRect(-cf.size / 2, -cf.size / 4, cf.size, cf.size * 0.55);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      cancelAnimationFrame(resizeRafId);
      observer.disconnect();
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    // Allow tapping directly on a candle flame/stick to toggle it
    let closest: CandleState | null = null;
    let closestDist = 34;

    for (const pos of candleScreenPositionsRef.current) {
      const candleMidY = (pos.y + pos.topY) / 2 - 8;
      const dist = Math.hypot(px - pos.x, py - candleMidY);
      if (dist < closestDist) {
        closestDist = dist;
        closest = candlesRef.current.find((c) => c.id === pos.id) || null;
      }
    }

    if (closest) {
      closest.lit = !closest.lit;
      closest.health = closest.lit ? 1 : 0;
      closest.ember = closest.lit ? 0 : 1;

      const litCount = candlesRef.current.filter((c) => c.lit).length;
      if (litCount > 0) {
        celebratedRef.current = false;
      } else if (!celebratedRef.current) {
        celebratedRef.current = true;
        callbacksRef.current.onAllExtinguished();
      }

      callbacksRef.current.onLitCountChange(litCount);
      callbacksRef.current.onCandleToggled(closest.lit);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full h-full min-h-[280px] select-none touch-manipulation">
      <canvas
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        className="absolute inset-0 block w-full h-full cursor-pointer"
        aria-label="Pastel de cumpleaños interactivo con velas encendidas"
      />
    </div>
  );
};
