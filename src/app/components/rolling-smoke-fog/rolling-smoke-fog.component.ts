import {
  AfterViewInit,
  Component,
  ElementRef,
  Input,
  OnChanges,
  OnDestroy,
  SimpleChanges,
  ViewChild,
} from '@angular/core';

export type SmokeDensity = 'calm' | 'normal' | 'surge' | 'parting';
export type SmokeTint = 'night' | 'dawn' | 'crimson';

interface SmokePuff {
  layer: 0 | 1 | 2; // 0 = far back, 1 = mid pier/water, 2 = near camera foreground
  x: number;
  y: number;
  baseRadius: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  phase: number;
  growSpeed: number;
  alpha: number;
  variant: number;
  sideDir: -1 | 1; // Used when parting outward
}

@Component({
  selector: 'app-rolling-smoke-fog',
  standalone: true,
  template: `
    <canvas
      #smokeCanvas
      class="pointer-events-none absolute inset-0 h-full w-full"
      aria-hidden="true"
    ></canvas>
  `,
})
export class RollingSmokeFogComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('smokeCanvas', { static: true }) private canvasRef!: ElementRef<HTMLCanvasElement>;

  @Input() density: SmokeDensity = 'normal';
  @Input() tint: SmokeTint = 'night';
  /** Limits which depth layers render (useful for splitting behind/front of actors) */
  @Input() layers: Array<0 | 1 | 2> = [0, 1, 2];

  private ctx: CanvasRenderingContext2D | null = null;
  private width = 0;
  private height = 0;
  private rafId: number | null = null;
  private lastTime = 0;
  private puffs: SmokePuff[] = [];
  private puffSprites: HTMLCanvasElement[] = [];
  private currentDensityBoost = 0;
  private partingProgress = 0; // 0 = thick full screen, 1 = parted to calm mist

  private readonly handleResize = () => this.resize();

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d');
    if (!this.ctx) return;

    this.resize();
    this.buildSmokeSprites();
    this.seedPuffs();
    window.addEventListener('resize', this.handleResize);
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['tint'] && this.ctx) {
      this.buildSmokeSprites();
    }
    if (changes['density'] && this.density === 'parting') {
      this.partingProgress = 0;
    }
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
    // Half DPR is ideal for soft smoke (silky smooth 60fps & naturally soft edges)
    const scale = Math.min(window.devicePixelRatio || 1, 1.25) * 0.75;
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    canvas.width = Math.max(1, Math.floor(this.width * scale));
    canvas.height = Math.max(1, Math.floor(this.height * scale));
    this.ctx?.setTransform(scale, 0, 0, scale, 0, 0);
  }

  private getPalette(): Array<[number, number, number]> {
    if (this.tint === 'dawn') {
      return [
        [122, 144, 170], // Layer 0: cool dawn blue-grey
        [208, 212, 216], // Layer 1: misty pale morning white
        [232, 224, 212], // Layer 2: warm translucent foreground mist
      ];
    }
    if (this.tint === 'crimson') {
      return [
        [90, 32, 38],
        [130, 48, 54],
        [150, 74, 78],
      ];
    }
    // Night river fog
    return [
      [104, 120, 138], // Layer 0: far blue-grey smoke
      [176, 188, 198], // Layer 1: mid misty grey-white
      [204, 214, 224], // Layer 2: near translucent wisps
    ];
  }

  /** Pre-renders 3 organic multi-lobe cloud sprites per layer (9 total) for fast volumetric smoke */
  private buildSmokeSprites(): void {
    this.puffSprites = [];
    const palette = this.getPalette();

    for (let layer = 0; layer < 3; layer++) {
      const [r, g, b] = palette[layer];
      for (let v = 0; v < 3; v++) {
        const size = 256;
        const off = document.createElement('canvas');
        off.width = size;
        off.height = size;
        const c = off.getContext('2d')!;

        // Combine 5 offset soft radial lobes to create an irregular billowing smoke cloud
        const lobes = [
          { x: 128, y: 128, rad: 96, a: 0.42 },
          { x: 92 + v * 10, y: 118 - v * 6, rad: 74, a: 0.32 },
          { x: 162 - v * 8, y: 134 + v * 6, rad: 78, a: 0.3 },
          { x: 122 - v * 6, y: 162 - v * 8, rad: 68, a: 0.25 },
          { x: 144 + v * 8, y: 94 + v * 6, rad: 64, a: 0.24 },
        ];

        for (const l of lobes) {
          const grad = c.createRadialGradient(l.x, l.y, l.rad * 0.08, l.x, l.y, l.rad);
          grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${l.a})`);
          grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(l.a * 0.48).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
          c.fillStyle = grad;
          c.beginPath();
          c.arc(l.x, l.y, l.rad, 0, Math.PI * 2);
          c.fill();
        }

        this.puffSprites.push(off);
      }
    }
  }

  private seedPuffs(): void {
    this.puffs = [];
    const counts: Record<0 | 1 | 2, number> = { 0: 12, 1: 14, 2: 10 };

    ([0, 1, 2] as const).forEach((layer) => {
      const n = counts[layer];
      for (let i = 0; i < n; i++) {
        const isLeft = i % 2 === 0;
        const baseRadius =
          layer === 0
            ? Math.max(this.width, 700) * (0.24 + Math.random() * 0.14)
            : layer === 1
              ? Math.max(this.width, 700) * (0.19 + Math.random() * 0.12)
              : Math.max(this.width, 700) * (0.16 + Math.random() * 0.1);

        const yMin = layer === 0 ? 0.28 : layer === 1 ? 0.5 : 0.72;
        const yMax = layer === 0 ? 0.68 : layer === 1 ? 0.86 : 1.04;

        this.puffs.push({
          layer,
          x: (Math.random() * 1.4 - 0.2) * this.width,
          y: this.height * (yMin + Math.random() * (yMax - yMin)),
          baseRadius,
          vx:
            layer === 0
              ? (8 + Math.random() * 10) * (Math.random() < 0.5 ? 1 : -1)
              : layer === 1
                ? 22 + Math.random() * 20
                : -28 - Math.random() * 22,
          vy: layer === 1 ? -4 - Math.random() * 5 : (Math.random() - 0.5) * 4,
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * (layer === 0 ? 0.08 : 0.16),
          phase: Math.random() * Math.PI * 2,
          growSpeed: 0.35 + Math.random() * 0.45,
          alpha: layer === 0 ? 0.28 : layer === 1 ? 0.34 : 0.24,
          variant: i % 3,
          sideDir: isLeft ? -1 : 1,
        });
      }
    });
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

    // Smoothly transition surge boost
    const targetBoost = this.density === 'surge' ? 1 : 0;
    this.currentDensityBoost += (targetBoost - this.currentDensityBoost) * Math.min(1, dt * 3.2);

    // Advance parting animation (0 -> 1 over ~2.6s)
    if (this.density === 'parting') {
      this.partingProgress = Math.min(1, this.partingProgress + dt / 2.6);
    }

    const densityMult =
      this.density === 'calm'
        ? 0.58
        : this.density === 'parting'
          ? 1.55 - this.partingProgress * 0.95
          : 0.85 + this.currentDensityBoost * 1.15;

    const speedMult = 1 + this.currentDensityBoost * 2.1;

    for (const p of this.puffs) {
      if (!this.layers.includes(p.layer)) continue;

      // Move, rotate & softly expand/breathe
      p.x += p.vx * speedMult * dt;
      p.y += p.vy * dt;
      p.angle += p.spin * dt;

      // Wrap around horizontally
      const margin = p.baseRadius * 1.1;
      if (p.x > this.width + margin) p.x = -margin;
      if (p.x < -margin) p.x = this.width + margin;
      if (p.y < this.height * 0.15) p.y = this.height * 0.95;
      if (p.y > this.height * 1.12) p.y = this.height * 0.35;

      // During 'parting' on ending screen, push puffs gently outward from center
      let drawX = p.x;
      if (this.density === 'parting') {
        const partOffset = Math.sin(this.partingProgress * Math.PI * 0.5) * this.width * 0.24;
        drawX += p.sideDir * partOffset;
      }

      const breathe = 0.88 + 0.18 * Math.sin(elapsed * p.growSpeed + p.phase);
      const radius = p.baseRadius * breathe * (1 + this.currentDensityBoost * 0.28);
      const alpha = Math.min(0.85, p.alpha * densityMult);

      const sprite = this.puffSprites[p.layer * 3 + p.variant];
      if (!sprite) continue;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(drawX, p.y);
      ctx.rotate(p.angle);
      ctx.drawImage(sprite, -radius, -radius * 0.72, radius * 2, radius * 1.44);
      ctx.restore();
    }
  }
}
