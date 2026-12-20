import { Component } from '@angular/core';

@Component({
  selector: 'app-jumpscare-overlay',
  standalone: true,
  template: `
    <div
      class="fixed inset-0 z-50 flex items-center justify-center overflow-hidden animate-strobe-blackout-crimson"
    >
      <div class="relative flex h-full w-full items-center justify-center animate-shake-violent">
        <!-- Multi-stage 0.12s blackout -> Negative Invert flash -> full-screen violent impact -->
        <div class="flex items-center justify-center animate-jumpscare-multistage">
          <div
            class="aspect-square h-[min(104dvh,104vw)] w-[min(104dvh,104vw)] sprite-sheet-4 select-none"
            style="
              background-image: url('assets/jumpscare_face_sheet.png');
              animation-duration: 0.28s;
            "
            role="img"
            aria-label="Jump Scare"
          ></div>
        </div>
      </div>

      <!-- Dark blood-splatter & black-rot creeping edge border -->
      <div
        class="pointer-events-none absolute inset-0"
        style="
          background:
            radial-gradient(circle at 50% 50%, transparent 22%, rgba(92, 3, 9, 0.78) 68%, rgba(4, 0, 2, 0.98) 100%),
            radial-gradient(ellipse at 12% 14%, rgba(125, 6, 14, 0.65) 0%, transparent 32%),
            radial-gradient(ellipse at 88% 82%, rgba(110, 4, 12, 0.62) 0%, transparent 34%),
            radial-gradient(ellipse at 84% 16%, rgba(18, 0, 4, 0.75) 0%, transparent 30%);
        "
      ></div>
    </div>
  `,
})
export class JumpscareOverlayComponent {}
