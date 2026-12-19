import {
  Component,
  EventEmitter,
  HostListener,
  OnDestroy,
  OnInit,
  Output,
  computed,
  inject,
  signal,
} from '@angular/core';
import { AudioService } from '../../services/audio.service';
import { AtmosphereParticlesComponent } from '../atmosphere-particles/atmosphere-particles.component';
import { RollingSmokeFogComponent } from '../rolling-smoke-fog/rolling-smoke-fog.component';

type SpeakerId = 'keeper' | 'ferryman';

interface DialogueSegment {
  text: string;
  italic?: boolean;
  strong?: boolean;
}

interface IntroDialogueLine {
  speaker: SpeakerId;
  speakerName: string;
  segments: DialogueSegment[];
}

const INTRO_DIALOGUE: IntroDialogueLine[] = [
  {
    speaker: 'keeper',
    speakerName: 'ลุงคนเฝ้าท่าเรือ',
    segments: [{ text: 'คืนนี้หมอกลงจัดผิดปกติ... ยังจะออกเรือเที่ยวสุดท้ายอีกเรอะ?' }],
  },
  {
    speaker: 'ferryman',
    speakerName: 'คนขับเรือ (เรา)',
    segments: [
      {
        text: 'ยังมีชาวบ้านติดค้างอยู่ตามท่าเรือร้างอีก 10 คนครับลุง ถ้าไม่ไปรับตอนนี้ พวกเขาไม่รอดถึงเช้าแน่',
      },
    ],
  },
  {
    speaker: 'keeper',
    speakerName: 'ลุงคนเฝ้าท่าเรือ',
    segments: [
      { text: 'งั้นเอ็งรับตะเกียงนี้ไป... แล้วจำกฎให้ขึ้นใจ สิ่งที่เดินออกมาจากหมอกคืนนี้ ' },
      { text: 'ไม่ใช่มนุษย์ทั้งหมด', italic: true },
    ],
  },
  {
    speaker: 'keeper',
    speakerName: 'ลุงคนเฝ้าท่าเรือ',
    segments: [
      { text: 'ดูให้ดีก่อนรับขึ้นเรือ บางตัวมันปลอมตัวมา... ถ้าเห็นอะไรผิดปกติ รีบ ' },
      { text: "'แกะเชือก / ออกเรือ'", strong: true },
      { text: ' ก่อนที่มันจะก้าวขึ้นมา' },
    ],
  },
  {
    speaker: 'ferryman',
    speakerName: 'คนขับเรือ (เรา)',
    segments: [{ text: 'ครับ... จะพากลับมาให้ได้มากที่สุด' }],
  },
];

@Component({
  selector: 'app-intro-story',
  standalone: true,
  imports: [RollingSmokeFogComponent, AtmosphereParticlesComponent],
  template: `
    <div
      class="relative h-dvh w-screen overflow-hidden bg-[#050507] text-[#f4efe6] transition-opacity duration-700 cursor-pointer"
      [class.opacity-0]="isFadingOut()"
      (click)="handleAdvance()"
    >
      <!-- Dimmed Painted Pier Backdrop -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden">
        <img
          src="assets/bg_pier.png"
          alt="ท่าน้ำยามค่ำคืน"
          class="h-full w-full object-cover object-center animate-boat-sway brightness-[0.52] contrast-[1.08]"
          draggable="false"
        />
      </div>

      <!-- Rolling Smoke Fog -->
      <div class="pointer-events-none absolute inset-0 z-[2]">
        <app-rolling-smoke-fog density="normal" tint="night" />
      </div>

      <!-- Diagonal Rain & Warm Lantern Dust -->
      <div class="pointer-events-none absolute inset-0 z-[3]">
        <app-atmosphere-particles [rainCount]="60" [dustCount]="24" />
      </div>

      <!-- Warm Bow Lantern Ambient Glow -->
      <div
        class="pointer-events-none absolute inset-0 z-[4] animate-lantern-flicker"
        style="background: radial-gradient(circle at 50% 82%, rgba(245, 183, 98, 0.2) 0%, rgba(212, 128, 48, 0.06) 32%, transparent 62%);"
      ></div>

      <!-- Peripheral Vignette -->
      <div
        class="pointer-events-none absolute inset-0 z-[5]"
        style="background: radial-gradient(circle at 50% 42%, rgba(5, 5, 7, 0.12) 20%, rgba(5, 5, 7, 0.78) 85%, rgba(5, 5, 7, 0.96) 100%);"
      ></div>

      <!-- Foreground Cutscene Layout (Portraits + Bottom Dialogue Box) -->
      <div class="relative z-10 flex h-full w-full flex-col justify-end safe-hud-padding sm:px-8 sm:pb-7">
        <!-- Bust Portraits Layer (anchored directly above the dialogue box) -->
        <div class="pointer-events-none relative mx-auto flex w-full max-w-5xl items-end justify-between px-1 sm:px-6 -mb-3 sm:-mb-5">
          <!-- Left Portrait: Ferryman (Us) -->
          <div
            class="origin-bottom transition-all duration-500 ease-out"
            [style.transform]="activeSpeaker() === 'ferryman' ? 'scale(1.03)' : 'scale(0.98)'"
            [style.filter]="
              activeSpeaker() === 'ferryman'
                ? 'brightness(0.95) drop-shadow(0 0 18px rgba(245, 183, 98, 0.36))'
                : 'brightness(0.42)'
            "
            [class.z-20]="activeSpeaker() === 'ferryman'"
            [class.z-10]="activeSpeaker() !== 'ferryman'"
          >
            <img
              src="assets/char_ferryman.png"
              alt="คนขับเรือ"
              class="h-[34dvh] max-h-[380px] min-h-[175px] w-auto object-contain object-bottom sm:h-[46dvh] sm:max-h-[450px]"
              draggable="false"
            />
          </div>

          <!-- Right Portrait: Pier Keeper -->
          <div
            class="origin-bottom transition-all duration-500 ease-out"
            [style.transform]="activeSpeaker() === 'keeper' ? 'scale(1.03)' : 'scale(0.98)'"
            [style.filter]="
              activeSpeaker() === 'keeper'
                ? 'brightness(0.95) drop-shadow(0 0 18px rgba(245, 183, 98, 0.36))'
                : 'brightness(0.42)'
            "
            [class.z-20]="activeSpeaker() === 'keeper'"
            [class.z-10]="activeSpeaker() !== 'keeper'"
          >
            <img
              src="assets/char_keeper.png"
              alt="ลุงคนเฝ้าท่าเรือ"
              class="h-[34dvh] max-h-[380px] min-h-[175px] w-auto object-contain object-bottom sm:h-[46dvh] sm:max-h-[450px]"
              draggable="false"
            />
          </div>
        </div>

        <!-- Minimal Bottom Dialogue Box (Kanit, bg-black/70 backdrop-blur-sm) -->
        <div class="relative z-30 mx-auto w-full max-w-4xl rounded-sm border border-[#f4efe6]/20 bg-black/70 px-5 py-4 shadow-[0_14px_45px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:px-7 sm:py-5">
          <!-- Speaker Name & Progress Dots -->
          <div class="mb-2.5 flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span
                class="inline-block h-2 w-2 rounded-full"
                [class.bg-[#f5b762]]="activeSpeaker() === 'keeper'"
                [class.bg-[#cbd5e1]]="activeSpeaker() === 'ferryman'"
              ></span>
              <span
                class="text-sm font-medium tracking-wider sm:text-base"
                [class.text-[#f5b762]]="activeSpeaker() === 'keeper'"
                [class.text-[#f4efe6]]="activeSpeaker() === 'ferryman'"
              >
                {{ currentLine().speakerName }}
              </span>
            </div>

            <div class="flex items-center gap-1.5">
              @for (line of lines; track $index) {
                <span
                  class="h-1 rounded-full transition-all duration-300"
                  [class.w-5]="currentIndex() === $index"
                  [class.bg-[#f5b762]]="currentIndex() === $index"
                  [class.w-1.5]="currentIndex() !== $index"
                  [class.bg-[#f4efe6]/35]="currentIndex() > $index"
                  [class.bg-[#f4efe6]/15]="currentIndex() < $index"
                ></span>
              }
            </div>
          </div>

          <!-- Typewriter Dialogue Text -->
          <p class="min-h-[68px] text-base font-light leading-[1.8] tracking-[0.02em] text-[#f4efe6]/95 sm:min-h-[76px] sm:text-lg md:text-xl">
            @for (seg of visibleSegments(); track $index) {
              @if (seg.italic) {
                <em class="font-normal italic text-[#ffd28a]">{{ seg.text }}</em>
              } @else if (seg.strong) {
                <strong class="font-semibold text-[#f5b762]">{{ seg.text }}</strong>
              } @else {
                <span>{{ seg.text }}</span>
              }
            }
            @if (!isTypingComplete()) {
              <span class="ml-0.5 inline-block h-[1.05em] w-[2px] align-middle bg-[#f5b762] animate-pulse"></span>
            }
          </p>

          <!-- Bottom Bar inside Box: Continue prompt + Skip Button -->
          <div class="mt-3 flex items-center justify-between border-t border-[#f4efe6]/10 pt-2.5 text-[11px] font-light text-[#f4efe6]/50 sm:text-xs">
            <span
              class="transition-opacity duration-300"
              [class.opacity-100]="isTypingComplete()"
              [class.opacity-45]="!isTypingComplete()"
            >
              {{ isTypingComplete() ? 'คลิก หรือกด [SPACE] เพื่อไปต่อ ▸' : 'คลิกเพื่อแสดงข้อความเต็ม' }}
            </span>

            <button
              type="button"
              (click)="skipIntro($event)"
              class="rounded-sm border border-[#f4efe6]/20 bg-white/5 px-3 py-1 text-[11px] font-light tracking-wider text-[#f4efe6]/75 transition hover:border-[#f4efe6]/55 hover:bg-white/10 hover:text-[#f4efe6] cursor-pointer sm:text-xs"
            >
              ข้าม (Skip)
            </button>
          </div>
        </div>
      </div>
    </div>
  `,
})
export class IntroStoryComponent implements OnInit, OnDestroy {
  private readonly audio = inject(AudioService);

  @Output() readonly completed = new EventEmitter<void>();

  readonly lines = INTRO_DIALOGUE;
  readonly currentIndex = signal(0);
  readonly revealedCharCount = signal(0);
  readonly isTypingComplete = signal(false);
  readonly isFadingOut = signal(false);

  readonly currentLine = computed(() => this.lines[this.currentIndex()]);
  readonly activeSpeaker = computed(() => this.currentLine().speaker);

  readonly fullPlainLength = computed(() =>
    this.currentLine().segments.reduce((sum, s) => sum + s.text.length, 0),
  );

  readonly visibleSegments = computed<DialogueSegment[]>(() => {
    let remaining = this.revealedCharCount();
    const result: DialogueSegment[] = [];
    for (const seg of this.currentLine().segments) {
      if (remaining <= 0) break;
      const slice = seg.text.slice(0, remaining);
      result.push({ ...seg, text: slice });
      remaining -= seg.text.length;
    }
    return result;
  });

  private typeTimer: ReturnType<typeof setInterval> | null = null;
  private finishTimer: ReturnType<typeof setTimeout> | null = null;
  private finished = false;

  ngOnInit(): void {
    this.audio.startAmbience('intro');
    this.startTypingLine(0);
  }

  ngOnDestroy(): void {
    this.clearAllTimers();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if (event.code === 'Space' || event.code === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        this.handleAdvance();
      }
    }
  }

  handleAdvance(): void {
    if (this.finished || this.isFadingOut()) return;

    if (!this.isTypingComplete()) {
      this.stopTypeTimer();
      this.revealedCharCount.set(this.fullPlainLength());
      this.isTypingComplete.set(true);
      return;
    }

    const nextIdx = this.currentIndex() + 1;
    if (nextIdx >= this.lines.length) {
      this.finishIntro();
      return;
    }
    this.startTypingLine(nextIdx);
  }

  skipIntro(event: MouseEvent): void {
    event.stopPropagation();
    this.finishIntro();
  }

  private startTypingLine(index: number): void {
    this.stopTypeTimer();
    this.currentIndex.set(index);
    this.revealedCharCount.set(0);
    this.isTypingComplete.set(false);

    const totalLen = this.lines[index].segments.reduce((sum, s) => sum + s.text.length, 0);
    let count = 0;

    this.typeTimer = setInterval(() => {
      count++;
      this.revealedCharCount.set(count);
      if (count % 3 === 0) {
        this.audio.playTypeTick();
      }
      if (count >= totalLen) {
        this.stopTypeTimer();
        this.isTypingComplete.set(true);
      }
    }, 30);
  }

  private finishIntro(): void {
    if (this.finished) return;
    this.finished = true;
    this.clearAllTimers();
    this.isFadingOut.set(true);

    // Rope creak as boat sets off; GameEngine.enterPier(20, true) rings the dock bell on arrival
    this.audio.playRopeUntie(550);

    this.finishTimer = setTimeout(() => {
      this.completed.emit();
    }, 680);
  }

  private stopTypeTimer(): void {
    if (this.typeTimer) {
      clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
  }

  private clearAllTimers(): void {
    this.stopTypeTimer();
    if (this.finishTimer) {
      clearTimeout(this.finishTimer);
      this.finishTimer = null;
    }
  }
}
