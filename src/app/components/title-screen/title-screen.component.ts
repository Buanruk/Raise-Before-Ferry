import {
  AfterViewInit,
  Component,
  ElementRef,
  EventEmitter,
  OnDestroy,
  Output,
  ViewChild,
  inject,
  signal,
} from '@angular/core';
import { AudioService } from '../../services/audio.service';
import { AtmosphereParticlesComponent } from '../atmosphere-particles/atmosphere-particles.component';
import { RollingSmokeFogComponent } from '../rolling-smoke-fog/rolling-smoke-fog.component';

type InfoModalType = 'none' | 'support' | 'policy';

@Component({
  selector: 'app-title-screen',
  standalone: true,
  imports: [AtmosphereParticlesComponent, RollingSmokeFogComponent],
  template: `
    <div class="relative h-dvh w-screen overflow-hidden bg-[#050507] text-[#f4efe6]">
      <!-- Full-Screen Looping Title Background Video (/assets/theame.mp4) -->
      <video
        #bgVideo
        autoplay
        loop
        [muted]="true"
        muted
        playsinline
        preload="auto"
        poster="assets/bg_pier.png"
        class="fixed inset-0 z-0 h-full w-full object-cover object-center pointer-events-none brightness-[0.86]"
      >
        <source src="assets/theame.mp4" type="video/mp4" />
      </video>

      <!-- Subtle Dark Scrim for Text Readability -->
      <div class="pointer-events-none fixed inset-0 z-[1] bg-black/35"></div>

      <!-- Rain & Warm Lantern Dust Particles -->
      <div class="pointer-events-none fixed inset-0 z-[2]">
        <app-atmosphere-particles [rainCount]="48" [dustCount]="22" />
      </div>

      <!-- Subtle 3-Layer Volumetric Rolling Smoke Fog -->
      <div class="pointer-events-none fixed inset-0 z-[3] opacity-65">
        <app-rolling-smoke-fog density="calm" tint="night" />
      </div>

      <!-- Radial Vignette -->
      <div
        class="pointer-events-none fixed inset-0 z-[4]"
        style="background: radial-gradient(circle at 50% 45%, rgba(5, 5, 7, 0.08) 20%, rgba(5, 5, 7, 0.62) 72%, rgba(5, 5, 7, 0.92) 100%);"
      ></div>

      <!-- Top-right Mute Toggle -->
      <div class="absolute top-4 right-4 z-20 sm:top-6 sm:right-6">
        <button
          type="button"
          (click)="audio.toggleMute()"
          class="flex h-10 w-10 items-center justify-center rounded-full border border-[#f4efe6]/20 bg-black/55 text-[#f4efe6]/85 backdrop-blur-sm transition hover:border-[#f4efe6]/50 hover:text-white cursor-pointer"
          [attr.aria-label]="audio.isMuted() ? 'เปิดเสียง' : 'ปิดเสียง'"
          [title]="audio.isMuted() ? 'เปิดเสียง' : 'ปิดเสียง'"
        >
          @if (audio.isMuted()) {
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M23 9l-6 6M17 9l6 6" />
            </svg>
          } @else {
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          }
        </button>
      </div>

      <!-- Main Title Content (z-10) -->
      <div class="relative z-10 flex h-full flex-col items-center justify-between safe-hud-padding py-8 sm:py-12">
        <div class="text-center opacity-85">
          <span class="inline-block border border-[#f4efe6]/20 bg-black/45 px-4 py-1 text-xs tracking-[0.28em] text-[#f5b762]/90 uppercase backdrop-blur-sm">
            Pier 20 → Pier 01
          </span>
        </div>

        <div class="flex max-w-2xl flex-col items-center text-center animate-fade-in-up">
          <img
            src="assets/logo.png"
            alt="Raise Before Ferry Logo"
            class="mb-4 h-16 w-16 rounded-full border border-[#f5b762]/45 object-cover shadow-[0_0_24px_rgba(245,183,98,0.28)] sm:h-20 sm:w-20"
            draggable="false"
          />
          <p class="mb-2 text-xs font-light tracking-[0.35em] text-[#f4efe6]/75 uppercase sm:text-sm">
            Thai River Ferry Horror
          </p>
          <h1 class="text-5xl font-semibold tracking-[0.06em] text-[#f4efe6] drop-shadow-[0_6px_30px_rgba(0,0,0,0.95)] sm:text-7xl">
            Raise Before Ferry
          </h1>
          <h2 class="mt-2 text-2xl font-light tracking-[0.18em] text-[#f5b762] drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)] sm:text-3xl">
            เรือเที่ยวสุดท้าย
          </h2>

          <p class="mt-6 max-w-lg text-sm font-light leading-relaxed text-[#f4efe6]/85 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] sm:text-base">
            รับผู้รอดชีวิตให้ครบ 10 คนก่อนรุ่งสาง<br class="hidden sm:inline" />
            หากพบสิ่งผิดปกติในหมอก... จงรีบแกะเชือกออกเรือทันที
          </p>

          <div class="mt-9 w-full max-w-xs sm:max-w-sm">
            <button
              type="button"
              (click)="onStartClick()"
              class="min-h-[54px] w-full rounded-sm border border-[#f5b762]/70 bg-[#f4efe6] px-8 py-3.5 text-lg font-medium tracking-wider text-[#09090b] shadow-[0_0_30px_rgba(245,183,98,0.22)] transition duration-200 hover:bg-[#f5b762] hover:shadow-[0_0_36px_rgba(245,183,98,0.45)] active:scale-[0.98] cursor-pointer"
            >
              เริ่มเดินทาง
            </button>
          </div>
        </div>

        <!-- Professional Footer: Controls + Creator Credit + Support + Legal Policy -->
        <footer class="flex w-full max-w-3xl flex-col items-center gap-2 text-center text-[11px] font-light tracking-wider text-[#f4efe6]/60 sm:text-xs">
          <span>ควบคุม: คลิกปุ่ม หรือกด [SPACE] เพื่อแกะเชือก / ออกเรือ • แนะนำเปิดเสียง</span>
          <div class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-[#f4efe6]/55">
            <span>Created by <strong class="font-medium text-[#f4efe6]/85">Peerapat Buasa</strong></span>
            <span class="opacity-40">•</span>
            <button
              type="button"
              (click)="activeModal.set('support')"
              class="underline-offset-4 transition hover:text-[#f5b762] hover:underline cursor-pointer"
            >
              สนับสนุนผู้สร้าง (Support)
            </button>
            <span class="opacity-40">•</span>
            <button
              type="button"
              (click)="activeModal.set('policy')"
              class="underline-offset-4 transition hover:text-[#f4efe6] hover:underline cursor-pointer"
            >
              ข้อกำหนดและนโยบาย (Policy)
            </button>
          </div>
          <span class="text-[10px] text-[#f4efe6]/35">© 2026 Peerapat Buasa. All rights reserved.</span>
        </footer>
      </div>

      <!-- =====================================================
           SUPPORT MODAL (Scaffold ready for real links)
           ===================================================== -->
      @if (activeModal() === 'support') {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          (click)="activeModal.set('none')"
        >
          <div
            class="w-full max-w-md rounded-sm border border-[#f4efe6]/20 bg-[#0b0d12] p-6 text-left text-[#f4efe6] shadow-2xl"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-start justify-between gap-3 border-b border-[#f4efe6]/12 pb-3">
              <div>
                <h3 class="text-lg font-medium text-[#f5b762]">สนับสนุนผู้สร้าง</h3>
                <p class="text-xs font-light text-[#f4efe6]/55">Support • Peerapat Buasa</p>
              </div>
              <button
                type="button"
                (click)="activeModal.set('none')"
                class="rounded-sm border border-[#f4efe6]/20 px-2.5 py-1 text-xs text-[#f4efe6]/75 hover:border-[#f4efe6]/50 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <p class="mt-4 text-xs font-light leading-relaxed text-[#f4efe6]/80 sm:text-sm">
              หากชื่นชอบเกม <strong class="font-medium text-white">Raise Before Ferry</strong> สามารถร่วมสนับสนุนกำลังใจเพื่อการพัฒนาโปรเจกต์ใหม่ๆ ของ <strong class="font-medium text-[#f5b762]">Peerapat Buasa</strong> ได้ผ่านช่องทางด้านล่างครับ
            </p>

            <!-- Support Channel Slots (ready for links / QR later) -->
            <div class="mt-4 flex flex-col gap-2.5">
              <div class="flex items-center justify-between rounded-sm border border-[#f4efe6]/12 bg-white/[0.03] px-4 py-3 text-xs">
                <span class="font-medium text-[#f4efe6]/90">PromptPay / QR Code</span>
                <span class="font-light text-[#f4efe6]/45">เร็วๆ นี้ (Coming soon)</span>
              </div>
              <div class="flex items-center justify-between rounded-sm border border-[#f4efe6]/12 bg-white/[0.03] px-4 py-3 text-xs">
                <span class="font-medium text-[#f4efe6]/90">Buy Me a Coffee / Ko-fi</span>
                <span class="font-light text-[#f4efe6]/45">เร็วๆ นี้ (Coming soon)</span>
              </div>
              <div class="flex items-center justify-between rounded-sm border border-[#f4efe6]/12 bg-white/[0.03] px-4 py-3 text-xs">
                <span class="font-medium text-[#f4efe6]/90">ติดต่อ / โซเชียล (Contact)</span>
                <span class="font-light text-[#f4efe6]/45">เร็วๆ นี้ (Coming soon)</span>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- =====================================================
           LEGAL POLICY & TERMS MODAL
           ===================================================== -->
      @if (activeModal() === 'policy') {
        <div
          class="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          (click)="activeModal.set('none')"
        >
          <div
            class="flex max-h-[85dvh] w-full max-w-lg flex-col overflow-hidden rounded-sm border border-[#f4efe6]/20 bg-[#0b0d12] text-left text-[#f4efe6] shadow-2xl"
            (click)="$event.stopPropagation()"
          >
            <div class="flex items-start justify-between gap-3 border-b border-[#f4efe6]/12 px-6 py-4">
              <div>
                <h3 class="text-lg font-medium text-[#f4efe6]">ข้อกำหนดและนโยบายการใช้งาน</h3>
                <p class="text-xs font-light text-[#f4efe6]/55">Terms of Use, Privacy Policy & Content Warning</p>
              </div>
              <button
                type="button"
                (click)="activeModal.set('none')"
                class="rounded-sm border border-[#f4efe6]/20 px-2.5 py-1 text-xs text-[#f4efe6]/75 hover:border-[#f4efe6]/50 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div class="space-y-4 overflow-y-auto px-6 py-5 text-xs font-light leading-relaxed text-[#f4efe6]/80 sm:text-sm">
              <section>
                <h4 class="font-medium text-[#ff787f]">1. คำเตือนเนื้อหาและแสงกะพริบ (Content & Photosensitivity Warning)</h4>
                <p class="mt-1">
                  เกมนี้มีเนื้อหาแนวสยองขวัญ เสียงดังฉับพลัน (Jump Scare) และแสงไฟกะพริบถี่ในบางฉาก ผู้ที่มีโรคประจำตัวเกี่ยวกับหัวใจหรือไวต่อแสงกะพริบ (Photosensitive Epilepsy) ควรเล่นด้วยความระมัดระวัง
                </p>
              </section>

              <section>
                <h4 class="font-medium text-[#f5b762]">2. ลิขสิทธิ์และข้อกำหนดการใช้งาน (Terms of Use)</h4>
                <p class="mt-1">
                  เกมนี้สร้างขึ้นโดย <strong>Peerapat Buasa</strong> ให้เล่นเพื่อความบันเทิงส่วนบุคคลเท่านั้น ห้ามนำไปจำหน่ายซ้ำ คัดลอก แก้ไข หรือเผยแพร่เชิงพาณิชย์โดยไม่ได้รับอนุญาตจากเจ้าของผลงาน ตัวละคร เรื่องราว และสถานที่ในเกมเป็นเพียงจินตนาการ
                </p>
              </section>

              <section>
                <h4 class="font-medium text-[#f4efe6]">3. นโยบายความเป็นส่วนตัว (Privacy Policy)</h4>
                <p class="mt-1">
                  เกมนี้ทำงานแบบ Client-Side ภายในเบราว์เซอร์ทั้งหมด <strong>ไม่มีการเก็บข้อมูลส่วนบุคคล ไม่มีการส่งข้อมูลไปยังเซิร์ฟเวอร์ และไม่มีการใช้คุกกี้ติดตามผู้ใช้งาน</strong> (Zero Data Collection)
                </p>
              </section>

              <section class="border-t border-[#f4efe6]/10 pt-3 text-[11px] text-[#f4efe6]/55">
                Developer & Creator: <strong class="font-medium text-[#f4efe6]/80">Peerapat Buasa</strong> • © 2026 All rights reserved.
              </section>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class TitleScreenComponent implements AfterViewInit, OnDestroy {
  readonly audio = inject(AudioService);
  readonly activeModal = signal<InfoModalType>('none');
  @Output() readonly startGame = new EventEmitter<void>();
  @ViewChild('bgVideo') private bgVideoRef?: ElementRef<HTMLVideoElement>;

  ngAfterViewInit(): void {
    const video = this.bgVideoRef?.nativeElement;
    if (video) {
      video.muted = true;
      video.play().catch(() => {});
    }
  }

  ngOnDestroy(): void {
    this.stopVideo();
  }

  onStartClick(): void {
    this.stopVideo();
    this.startGame.emit();
  }

  private stopVideo(): void {
    const video = this.bgVideoRef?.nativeElement;
    if (video) {
      video.pause();
      video.currentTime = 0;
    }
  }
}
