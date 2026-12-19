import { Component } from '@angular/core';

@Component({
  selector: 'app-jumpscare-overlay',
  standalone: true,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center overflow-hidden animate-strobe-crimson"
    >
      <div class="relative flex h-full w-full items-center justify-center animate-shake-violent">
        <!-- Outer zoom-punch wrapper so both punch & 4-frame sprite sheet play simultaneously -->
        <div class="flex items-center justify-center animate-jumpscare-punch">
          <div
            class="aspect-square h-[min(100dvh,100vw)] w-[min(100dvh,100vw)] sprite-sheet-4 select-none"
            style="
              background-image: url('assets/jumpscare_face_sheet.png');
              animation-duration: 0.35s;
            "
            role="img"
            aria-label="Jump Scare"
          ></div>
        </div>
      </div>

      <!-- Heavy crimson vignette -->
      <div
        class="pointer-events-none absolute inset-0"
        style="background: radial-gradient(circle at 50% 50%, transparent 28%, rgba(110, 4, 10, 0.72) 78%, rgba(0, 0, 0, 0.96) 100%);"
      ></div>
    </div>
  `,
})
export class JumpscareOverlayComponent {}
