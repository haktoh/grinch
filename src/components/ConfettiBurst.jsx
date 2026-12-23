import React, { useEffect, useRef } from 'react';

const COLORS = ['#9ad648', '#e6b84c', '#d0222a', '#fff6ea', '#b88aff', '#ffcf5c'];

/**
 * Lightweight zero-dependency canvas confetti burst triggered when a gift unlocks.
 * Automatically stops its animation loop once all particles finish falling.
 */
export function ConfettiBurst({ triggerKey, isGrandFinale = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!triggerKey) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const count = isGrandFinale ? 115 : 58;
    const originX = width * 0.5;
    const originY = height * (isGrandFinale ? 0.42 : 0.52);

    const particles = Array.from({ length: count }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * (isGrandFinale ? 2.4 : 1.9);
      const speed = (isGrandFinale ? 5.5 : 4.2) + Math.random() * (isGrandFinale ? 9.5 : 7);
      return {
        x: originX + (Math.random() - 0.5) * 60,
        y: originY + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isGrandFinale ? 2.5 : 1.5),
        size: 5 + Math.random() * 6,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.24,
        gravity: 0.19 + Math.random() * 0.08,
        drag: 0.985,
        alpha: 1,
        decay: isGrandFinale ? 0.0065 : 0.011,
        shape: Math.random() > 0.35 ? 'rect' : 'circle',
      };
    });

    let rafId = 0;

    const tick = () => {
      ctx.clearRect(0, 0, width, height);
      let alive = 0;

      for (const p of particles) {
        if (p.alpha <= 0.01) continue;
        alive += 1;

        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.alpha -= p.decay;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'rect') {
          ctx.fillRect(-p.size / 2, -p.size * 0.3, p.size, p.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerKey, isGrandFinale]);

  return <canvas ref={canvasRef} className="confetti-canvas" aria-hidden="true" />;
}
