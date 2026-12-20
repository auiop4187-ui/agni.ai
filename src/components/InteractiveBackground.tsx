import { useEffect, useRef } from 'react';
import type { ThemeMode } from '../types.ts';

interface InteractiveBackgroundProps {
  theme: ThemeMode;
  enabled?: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  hue: 'amber' | 'orange' | 'gold' | 'crimson';
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  alpha: number;
}

export function InteractiveBackground({ theme, enabled = true }: InteractiveBackgroundProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const shouldAnimate = enabled && !prefersReduced;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isDark = theme === 'dark';
    const particleCount = Math.min(72, Math.max(28, Math.floor((width * height) / 22000)));
    const hues: Particle['hue'][] = ['amber', 'orange', 'gold', 'crimson'];

    const colorMap: Record<Particle['hue'], string> = isDark
      ? {
          amber: '251, 191, 36',
          orange: '249, 115, 22',
          gold: '253, 224, 71',
          crimson: '239, 68, 68',
        }
      : {
          amber: '217, 119, 6',
          orange: '234, 88, 12',
          gold: '180, 83, 9',
          crimson: '185, 28, 28',
        };

    const particles: Particle[] = Array.from({ length: particleCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.36 - 0.1,
      radius: 1.4 + Math.random() * 2.2,
      alpha: isDark ? 0.32 + Math.random() * 0.45 : 0.18 + Math.random() * 0.28,
      hue: hues[idx % hues.length],
    }));

    const ripples: Ripple[] = [];
    const pointer = { x: width * 0.5, y: height * 0.5, active: false };

    const onPointerMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onClick = (e: MouseEvent) => {
      if (!shouldAnimate) return;
      ripples.push({ x: e.clientX, y: e.clientY, radius: 4, alpha: isDark ? 0.45 : 0.24 });
      if (ripples.length > 6) ripples.shift();
      // Gently push nearby embers outward on click
      for (const p of particles) {
        const dx = p.x - e.clientX;
        const dy = p.y - e.clientY;
        const dist = Math.hypot(dx, dy);
        if (dist > 0 && dist < 170) {
          const force = (1 - dist / 170) * 1.4;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });
    window.addEventListener('click', onClick, { passive: true });

    let rafId = 0;

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      // Soft radial ambient glow following pointer
      if (pointer.active || !shouldAnimate) {
        const gx = pointer.active ? pointer.x : width * 0.5;
        const gy = pointer.active ? pointer.y : height * 0.35;
        const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(260, width * 0.28));
        if (isDark) {
          grad.addColorStop(0, 'rgba(249, 115, 22, 0.12)');
          grad.addColorStop(0.45, 'rgba(234, 88, 12, 0.04)');
          grad.addColorStop(1, 'rgba(15, 17, 21, 0)');
        } else {
          grad.addColorStop(0, 'rgba(249, 115, 22, 0.09)');
          grad.addColorStop(0.5, 'rgba(251, 191, 36, 0.03)');
          grad.addColorStop(1, 'rgba(248, 247, 244, 0)');
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Click ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        r.radius += 3.2;
        r.alpha *= 0.94;
        if (r.alpha < 0.015) {
          ripples.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(249, 115, 22, ${r.alpha})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      // Update & draw particles
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (shouldAnimate) {
          // Gentle pointer attraction/swirl
          if (pointer.active) {
            const dx = pointer.x - p.x;
            const dy = pointer.y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist > 28 && dist < 190) {
              const pull = (1 - dist / 190) * 0.018;
              p.vx += (dx / dist) * pull;
              p.vy += (dy / dist) * pull;
            }
          }

          // Subtle damping so clicks settle gracefully
          p.vx *= 0.992;
          p.vy *= 0.992;
          p.x += p.vx;
          p.y += p.vy;

          // Keep a slight ambient speed floor
          if (Math.hypot(p.vx, p.vy) < 0.14) {
            p.vx += (Math.random() - 0.5) * 0.06;
            p.vy -= 0.04;
          }

          // Wrap edges cleanly
          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
          if (p.y < -12) p.y = height + 12;
          if (p.y > height + 12) p.y = -12;
        }

        const rgb = colorMap[p.hue];
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${p.alpha})`;
        ctx.fill();

        // Connecting constellation lines
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const dx = p.x - q.x;
          const dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 125) {
            const lineAlpha = (1 - dist / 125) * (isDark ? 0.16 : 0.1);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = `rgba(${rgb}, ${lineAlpha})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }

        // Line to pointer when close
        if (pointer.active) {
          const dx = p.x - pointer.x;
          const dy = p.y - pointer.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 155) {
            const lineAlpha = (1 - dist / 155) * (isDark ? 0.28 : 0.18);
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(249, 115, 22, ${lineAlpha})`;
            ctx.lineWidth = 0.9;
            ctx.stroke();
          }
        }
      }

      if (shouldAnimate) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('click', onClick);
    };
  }, [theme, enabled]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
}
