import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnDestroy,
  ViewChild,
} from '@angular/core';

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

@Component({
  selector: 'app-atmosphere-particles',
  standalone: true,
  template: `
    <canvas
      #canvas
      class="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    ></canvas>
  `,
})
export class AtmosphereParticlesComponent implements AfterViewInit, OnDestroy {
  @ViewChild('canvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;
  @Input() rainCount = 65;
  @Input() dustCount = 28;

  private ctx: CanvasRenderingContext2D | null = null;
  private rafId: number | null = null;
  private width = 0;
  private height = 0;
  private drops: RainDrop[] = [];
  private motes: DustMote[] = [];
  private lastTime = 0;

  private readonly handleResize = () => this.resize();

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    this.resize();
    this.seedParticles();
    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  ngOnDestroy(): void {
    window.removeEventListener('resize', this.handleResize);
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private resize(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    canvas.width = Math.floor(this.width * dpr);
    canvas.height = Math.floor(this.height * dpr);
    this.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private seedParticles(): void {
    this.drops = Array.from({ length: this.rainCount }, () => ({
      x: Math.random() * this.width,
      y: Math.random() * this.height,
      len: 12 + Math.random() * 18,
      speed: 360 + Math.random() * 240,
      alpha: 0.06 + Math.random() * 0.14,
    }));

    this.motes = Array.from({ length: this.dustCount }, () => ({
      x: this.width * (0.2 + Math.random() * 0.6),
      y: this.height * (0.35 + Math.random() * 0.62),
      r: 0.9 + Math.random() * 2.1,
      vx: (Math.random() - 0.5) * 18,
      vy: -6 - Math.random() * 12,
      alpha: 0.12 + Math.random() * 0.32,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private loop(now: number): void {
    const dt = Math.min((now - this.lastTime) / 1000, 0.05);
    this.lastTime = now;
    this.render(dt, now * 0.001);
    this.rafId = requestAnimationFrame((t) => this.loop(t));
  }

  private render(dt: number, elapsed: number): void {
    const ctx = this.ctx;
    if (!ctx) return;

    ctx.clearRect(0, 0, this.width, this.height);

    // 1. Thin diagonal rain drops
    ctx.lineWidth = 1;
    for (const d of this.drops) {
      d.x -= d.speed * 0.24 * dt;
      d.y += d.speed * dt;
      if (d.y > this.height + 24 || d.x < -30) {
        d.x = Math.random() * (this.width + 180);
        d.y = -20 - Math.random() * 60;
      }

      ctx.strokeStyle = `rgba(218, 229, 240, ${d.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      ctx.stroke();
    }

    // 2. Warm floating dust motes near bow lantern glow
    const lanternX = this.width * 0.5;
    const lanternY = this.height * 0.88;
    const glowRadius = Math.max(this.width, this.height) * 0.42;

    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(elapsed * 0.9 + m.phase) * 9) * dt;
      m.y += m.vy * dt;
      if (m.y < this.height * 0.28 || m.x < 0 || m.x > this.width) {
        m.x = this.width * (0.22 + Math.random() * 0.56);
        m.y = this.height * (0.72 + Math.random() * 0.26);
      }

      const dist = Math.hypot(m.x - lanternX, m.y - lanternY);
      const warmth = Math.max(0, 1 - dist / glowRadius);
      const flicker = 0.65 + 0.35 * Math.sin(elapsed * 2.4 + m.phase);
      const alpha = m.alpha * (0.25 + warmth * 0.9) * flicker;

      ctx.fillStyle =
        warmth > 0.25
          ? `rgba(255, 206, 130, ${alpha.toFixed(3)})`
          : `rgba(215, 225, 235, ${(alpha * 0.6).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
