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
import { GameEngineService } from '../../services/game-engine.service';
import { RollingSmokeFogComponent } from '../rolling-smoke-fog/rolling-smoke-fog.component';

type EndingStage = 'arriving' | 'keeper_dialogue' | 'summary';

interface EpilogueSegment {
  text: string;
  italic?: boolean;
}

@Component({
  selector: 'app-ending-screen',
  standalone: true,
  imports: [RollingSmokeFogComponent],
  template: `
    <div
      class="relative flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#06090f] safe-hud-padding text-[#f4efe6]"
      [class.cursor-pointer]="stage() === 'keeper_dialogue'"
      (click)="handleStageClick()"
    >
      <!-- =====================================================
           HOME PIER ARRIVAL SCENE (/assets/ending_home_pier.png)
           ===================================================== -->
      @if (isSurvivalEnding()) {
        <!-- Full-screen painted Home Pier background: zooms 1.12 -> 1.02 + continuous boat sway -->
        <div class="pointer-events-none absolute inset-0 overflow-hidden animate-home-pier-arrive">
          <img
            src="assets/ending_home_pier.png"
            alt="ท่าเรือที่บ้านยามรุ่งสาง"
            class="h-full w-full object-cover object-center animate-boat-sway"
            [class.brightness-[0.95]]="ending() === 'all_saved'"
            [class.brightness-[0.84]]="ending() === 'escaped'"
            draggable="false"
          />
        </div>

        <!-- Subtle Warm Amber Glow Overlays on House Windows & Pier Lantern -->
        <div
          class="pointer-events-none absolute inset-0 z-[2] transition-opacity duration-[2200ms]"
          [class.opacity-100]="dawnBrightened()"
          [class.opacity-20]="!dawnBrightened()"
        >
          <div
            class="absolute inset-0 animate-warm-dawn-pulse"
            [style.background]="
              ending() === 'all_saved'
                ? 'radial-gradient(ellipse at 50% 42%, rgba(255, 204, 122, 0.28) 0%, rgba(235, 152, 66, 0.1) 38%, transparent 68%)'
                : 'radial-gradient(ellipse at 50% 44%, rgba(248, 190, 114, 0.2) 0%, rgba(160, 185, 215, 0.08) 40%, transparent 70%)'
            "
          ></div>
          <div
            class="absolute top-[28%] left-[18%] h-[30%] w-[28%] rounded-full animate-lantern-flicker"
            style="background: radial-gradient(circle, rgba(255, 190, 92, 0.24) 0%, rgba(240, 140, 48, 0.08) 45%, transparent 72%);"
          ></div>
          <div
            class="absolute top-[28%] right-[16%] h-[32%] w-[30%] rounded-full animate-lantern-flicker"
            style="animation-delay: -1.4s; background: radial-gradient(circle, rgba(255, 196, 102, 0.26) 0%, rgba(240, 140, 48, 0.08) 45%, transparent 72%);"
          ></div>
        </div>

        <!-- 3-Layer Volumetric Rolling Smoke Fog (parts outward on entry, lingers softly over water) -->
        <div class="pointer-events-none absolute inset-0 z-[4]">
          <app-rolling-smoke-fog density="parting" tint="dawn" />
        </div>

        <!-- Eerie 1-time Lantern Flicker Flash for 0-survivor Ending -->
        @if (eerieLanternFlash()) {
          <div class="pointer-events-none fixed inset-0 z-[35] bg-black/82 animate-lantern-blackout"></div>
        }
      } @else {
        <!-- GAME OVER ('killed') Crimson Horror Backdrop + Crimson Rolling Smoke -->
        <div
          class="pointer-events-none absolute inset-0"
          style="background: radial-gradient(circle at 50% 35%, rgba(185, 28, 28, 0.34) 0%, rgba(69, 10, 10, 0.22) 45%, rgba(5, 5, 7, 0.99) 82%);"
        ></div>
        <div class="pointer-events-none absolute inset-0 z-[2]">
          <app-rolling-smoke-fog density="normal" tint="crimson" />
        </div>
      }

      <!-- Subtle Peripheral Vignette -->
      <div
        class="pointer-events-none absolute inset-0 z-[6]"
        style="background: radial-gradient(circle at 50% 48%, rgba(5, 8, 12, 0.04) 30%, rgba(5, 8, 12, 0.68) 100%);"
      ></div>

      <!-- =====================================================
           STAGE 2: KEEPER EPILOGUE DIALOGUE (at 2.5s after arrival)
           ===================================================== -->
      @if (isSurvivalEnding() && stage() !== 'arriving') {
        <div
          class="pointer-events-none fixed inset-0 z-[20] flex flex-col justify-end safe-hud-padding transition-opacity duration-700 sm:px-8 sm:pb-7"
          [class.opacity-100]="stage() === 'keeper_dialogue' && !keeperFadingOut()"
          [class.opacity-0]="stage() !== 'keeper_dialogue' || keeperFadingOut()"
        >
          <!-- Keeper Portrait rising smoothly from bottom-right -->
          <div class="mx-auto flex w-full max-w-4xl justify-end pr-2 sm:pr-6 -mb-3 sm:-mb-5">
            <div
              class="origin-bottom transition-all duration-700 ease-out"
              [class.translate-y-0]="keeperEntered()"
              [class.opacity-100]="keeperEntered()"
              [class.translate-y-10]="!keeperEntered()"
              [class.opacity-0]="!keeperEntered()"
              style="filter: brightness(0.96) drop-shadow(0 0 22px rgba(255, 195, 105, 0.42));"
            >
              <img
                src="assets/char_keeper.png"
                alt="ลุงคนเฝ้าท่าเรือ"
                class="h-[36dvh] max-h-[400px] min-h-[185px] w-auto object-contain object-bottom sm:h-[48dvh] sm:max-h-[460px]"
                draggable="false"
              />
            </div>
          </div>

          <!-- Keeper Dialogue Box (bg-black/65 backdrop-blur-sm) -->
          <div class="pointer-events-auto relative z-30 mx-auto w-full max-w-4xl rounded-sm border border-[#f4efe6]/22 bg-black/65 px-5 py-4 shadow-[0_14px_45px_rgba(0,0,0,0.85)] backdrop-blur-sm sm:px-7 sm:py-5">
            <div class="mb-2 flex items-center gap-2.5">
              <span class="inline-block h-2 w-2 rounded-full bg-[#f5b762]"></span>
              <span class="text-sm font-medium tracking-wider text-[#f5b762] sm:text-base">
                ลุงคนเฝ้าท่าเรือ
              </span>
            </div>

            <p class="min-h-[64px] text-base font-light leading-[1.8] tracking-[0.02em] text-[#f4efe6]/95 sm:min-h-[72px] sm:text-lg md:text-xl">
              @for (seg of visibleEpilogueSegments(); track $index) {
                @if (seg.italic) {
                  <em class="font-normal italic text-[#ff8a90]">{{ seg.text }}</em>
                } @else {
                  <span>{{ seg.text }}</span>
                }
              }
              @if (!epilogueTypingDone()) {
                <span class="ml-0.5 inline-block h-[1.05em] w-[2px] align-middle bg-[#f5b762] animate-pulse"></span>
              }
            </p>

            <div class="mt-3 flex items-center justify-between border-t border-[#f4efe6]/10 pt-2.5 text-[11px] font-light text-[#f4efe6]/55 sm:text-xs">
              <span>
                {{ epilogueTypingDone() ? 'คลิก หรือกด [SPACE] เพื่อดูสรุปผล ▸' : 'คลิกเพื่อแสดงข้อความเต็ม' }}
              </span>
              <button
                type="button"
                (click)="skipToSummary($event)"
                class="rounded-sm border border-[#f4efe6]/20 bg-white/5 px-3 py-1 text-[11px] font-light tracking-wider text-[#f4efe6]/75 transition hover:border-[#f4efe6]/55 hover:bg-white/10 hover:text-[#f4efe6] cursor-pointer sm:text-xs"
              >
                ข้าม
              </button>
            </div>
          </div>
        </div>
      }

      <!-- =====================================================
           STAGE 3: SUMMARY CARD (bg-black/45 backdrop-blur-sm)
           ===================================================== -->
      <div
        class="relative z-[25] flex w-full max-w-md flex-col items-center rounded-sm border border-[#f4efe6]/20 bg-black/45 px-5 py-7 text-center shadow-[0_18px_60px_rgba(0,0,0,0.7)] backdrop-blur-sm transition-all duration-1000 sm:max-w-lg sm:px-8 sm:py-8"
        [class.opacity-100]="stage() === 'summary'"
        [class.translate-y-0]="stage() === 'summary'"
        [class.pointer-events-auto]="stage() === 'summary'"
        [class.opacity-0]="stage() !== 'summary'"
        [class.translate-y-4]="stage() !== 'summary'"
        [class.pointer-events-none]="stage() !== 'summary'"
      >
        <span
          class="mb-3 inline-block rounded-sm border px-3.5 py-1 text-[11px] font-light tracking-[0.22em] uppercase sm:text-xs"
          [class.border-[#f5b762]/65]="ending() === 'all_saved'"
          [class.text-[#ffd58a]]="ending() === 'all_saved'"
          [class.bg-[#f5b762]/15]="ending() === 'all_saved'"
          [class.border-[#f4efe6]/40]="ending() === 'escaped'"
          [class.text-[#f4efe6]/90]="ending() === 'escaped'"
          [class.bg-black/30]="ending() === 'escaped'"
          [class.border-[#d4262f]/70]="ending() === 'killed'"
          [class.text-[#ff787f]]="ending() === 'killed'"
          [class.bg-[#d4262f]/20]="ending() === 'killed'"
        >
          {{ badgeLabel() }}
        </span>

        <h1
          class="text-3xl font-semibold tracking-[0.04em] drop-shadow-[0_4px_18px_rgba(0,0,0,0.85)] sm:text-5xl"
          [class.text-[#ffe0a8]]="ending() === 'all_saved'"
          [class.text-[#f4efe6]]="ending() === 'escaped'"
          [class.text-[#ff5964]]="ending() === 'killed'"
        >
          {{ titleText() }}
        </h1>

        <p class="mt-3.5 max-w-md text-sm font-light leading-relaxed text-[#f4efe6]/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] sm:text-base">
          {{ subtitleText() }}
        </p>

        <!-- Clean Stats -->
        <div class="mt-6 grid w-full max-w-xs grid-cols-2 gap-3 rounded-sm border border-[#f4efe6]/18 bg-black/45 px-4 py-3 backdrop-blur-sm">
          <div>
            <p class="text-[11px] font-light text-[#f4efe6]/65">ผู้รอดชีวิต</p>
            <p class="mt-0.5 text-xl font-medium text-[#f4efe6]">{{ engine.survivorsSaved() }}/10</p>
          </div>
          <div class="border-l border-[#f4efe6]/15">
            <p class="text-[11px] font-light text-[#f4efe6]/65">ท่าเรือล่าสุด</p>
            <p class="mt-0.5 text-xl font-medium text-[#f5b762]">
              PIER {{ engine.pierNumber().toString().padStart(2, '0') }}
            </p>
          </div>
        </div>

        <!-- Actions -->
        <div class="mt-7 flex w-full max-w-xs flex-col gap-3">
          <button
            type="button"
            (click)="playAgain.emit()"
            class="min-h-[48px] w-full rounded-sm px-6 py-3 text-base font-medium tracking-wider shadow-lg transition active:scale-[0.98] cursor-pointer"
            [class.bg-[#f5b762]]="ending() === 'all_saved'"
            [class.text-[#09090b]]="ending() !== 'killed'"
            [class.hover:bg-[#ffd28a]]="ending() === 'all_saved'"
            [class.bg-[#f4efe6]]="ending() === 'escaped'"
            [class.hover:bg-white]="ending() === 'escaped'"
            [class.bg-[#d4262f]]="ending() === 'killed'"
            [class.text-white]="ending() === 'killed'"
            [class.hover:bg-[#eb3640]]="ending() === 'killed'"
          >
            เล่นใหม่อีกครั้ง
          </button>

          <button
            type="button"
            (click)="goTitle.emit()"
            class="min-h-[44px] w-full rounded-sm border border-[#f4efe6]/28 bg-black/35 px-4 py-2.5 text-xs font-light tracking-wider text-[#f4efe6]/85 backdrop-blur-sm transition hover:border-[#f4efe6]/60 hover:text-white cursor-pointer"
          >
            กลับหน้าหลัก
          </button>
        </div>
      </div>
    </div>
  `,
})
export class EndingScreenComponent implements OnInit, OnDestroy {
  readonly engine = inject(GameEngineService);
  private readonly audio = inject(AudioService);

  @Output() readonly playAgain = new EventEmitter<void>();
  @Output() readonly goTitle = new EventEmitter<void>();

  readonly ending = computed(() => this.engine.endingType() ?? 'escaped');
  readonly isSurvivalEnding = computed(
    () => this.ending() === 'escaped' || this.ending() === 'all_saved',
  );

  readonly stage = signal<EndingStage>('arriving');
  readonly dawnBrightened = signal(false);
  readonly keeperEntered = signal(false);
  readonly keeperFadingOut = signal(false);
  readonly eerieLanternFlash = signal(false);

  // Epilogue typewriter state
  readonly epilogueCharCount = signal(0);
  readonly epilogueTypingDone = signal(false);

  readonly epilogueSegments = computed<EpilogueSegment[]>(() => {
    const saved = this.engine.survivorsSaved();
    if (saved >= 10) {
      return [
        {
          text: 'ครบทั้งสิบคนเลยเรอะ... เอ็งทำได้จริงๆ ด้วย ขอบใจมากนะไอ้หนุ่ม รีบพากันขึ้นฝั่งไปผิงไฟเถอะ คืนนี้มันจบแล้ว',
        },
      ];
    }
    if (saved >= 6) {
      return [
        {
          text: 'กลับมาได้ขนาดนี้ก็เก่งมากแล้ว... ส่วนคนที่เหลือในหมอก ก็ถือว่าเขาเลือกทางของเขาเอง พักผ่อนเถอะ',
        },
      ];
    }
    if (saved >= 1) {
      return [
        {
          text: 'หมอกคืนนี้มันโหดจริงๆ... อย่างน้อยเอ็งก็พาพวกเขากลับมาได้ ไม่ต้องโทษตัวเองหรอกนะ',
        },
      ];
    }
    return [
      { text: '...กลับมาคนเดียวเรอะ? แต่เดี๋ยวก่อน... ข้าว่าข้างหลังเอ็งบนเรือน่ะ มีบางอย่าง ' },
      { text: 'ตามมาด้วย', italic: true },
    ];
  });

  readonly epilogueTotalLen = computed(() =>
    this.epilogueSegments().reduce((sum, s) => sum + s.text.length, 0),
  );

  readonly visibleEpilogueSegments = computed<EpilogueSegment[]>(() => {
    let remaining = this.epilogueCharCount();
    const out: EpilogueSegment[] = [];
    for (const seg of this.epilogueSegments()) {
      if (remaining <= 0) break;
      out.push({ ...seg, text: seg.text.slice(0, remaining) });
      remaining -= seg.text.length;
    }
    return out;
  });

  private dawnTimer: ReturnType<typeof setTimeout> | null = null;
  private keeperTimer: ReturnType<typeof setTimeout> | null = null;
  private slideInTimer: ReturnType<typeof setTimeout> | null = null;
  private typeTimer: ReturnType<typeof setInterval> | null = null;
  private autoProceedTimer: ReturnType<typeof setTimeout> | null = null;
  private fadeTimer: ReturnType<typeof setTimeout> | null = null;
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private eeriePlayed = false;

  ngOnInit(): void {
    if (this.isSurvivalEnding()) {
      this.stage.set('arriving');

      // 0.45s: Dawn & house window glow warms up
      this.dawnTimer = setTimeout(() => {
        this.dawnBrightened.set(true);
      }, 450);

      // 2.5s: Keeper appears from bottom-right with peaceful docking bell
      this.keeperTimer = setTimeout(() => {
        this.stage.set('keeper_dialogue');
        this.audio.playDockBell();
        this.slideInTimer = setTimeout(() => {
          this.keeperEntered.set(true);
          this.startEpilogueTypewriter();
        }, 60);
      }, 2500);
    } else {
      this.stage.set('summary');
    }
  }

  ngOnDestroy(): void {
    this.clearTimers();
  }

  @HostListener('window:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if ((event.code === 'Space' || event.code === 'Enter') && this.stage() === 'keeper_dialogue') {
      event.preventDefault();
      if (!event.repeat) {
        this.handleStageClick();
      }
    }
  }

  handleStageClick(): void {
    if (this.stage() !== 'keeper_dialogue' || this.keeperFadingOut()) return;

    if (!this.epilogueTypingDone()) {
      this.finishTypingImmediately();
      return;
    }

    this.transitionToSummary();
  }

  skipToSummary(event: MouseEvent): void {
    event.stopPropagation();
    if (this.stage() === 'summary') return;
    this.clearTimers();
    this.keeperFadingOut.set(true);
    this.stage.set('summary');
  }

  private startEpilogueTypewriter(): void {
    const total = this.epilogueTotalLen();
    let count = 0;
    this.epilogueCharCount.set(0);
    this.epilogueTypingDone.set(false);

    this.typeTimer = setInterval(() => {
      count++;
      this.epilogueCharCount.set(count);
      if (count % 3 === 0) {
        this.audio.playTypeTick();
      }
      if (count >= total) {
        this.onEpilogueTypingComplete();
      }
    }, 32);
  }

  private finishTypingImmediately(): void {
    if (this.typeTimer) {
      clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
    this.epilogueCharCount.set(this.epilogueTotalLen());
    this.onEpilogueTypingComplete();
  }

  private onEpilogueTypingComplete(): void {
    if (this.typeTimer) {
      clearInterval(this.typeTimer);
      this.typeTimer = null;
    }
    this.epilogueTypingDone.set(true);

    // Lonely 0-survivor eerie ending sting!
    if (this.engine.survivorsSaved() === 0 && !this.eeriePlayed) {
      this.eeriePlayed = true;
      this.audio.playEerieWindWhistle();
    }

    // Auto-proceed to summary card after 4.5s
    if (this.autoProceedTimer) clearTimeout(this.autoProceedTimer);
    this.autoProceedTimer = setTimeout(() => {
      this.transitionToSummary();
    }, 4500);
  }

  private transitionToSummary(): void {
    if (this.keeperFadingOut() || this.stage() === 'summary') return;
    if (this.autoProceedTimer) {
      clearTimeout(this.autoProceedTimer);
      this.autoProceedTimer = null;
    }

    // For 0-survivor ending: trigger 1 dramatic lantern flicker blackout flash right before summary!
    if (this.engine.survivorsSaved() === 0) {
      this.eerieLanternFlash.set(true);
      this.flashTimer = setTimeout(() => {
        this.eerieLanternFlash.set(false);
        this.keeperFadingOut.set(true);
        this.fadeTimer = setTimeout(() => {
          this.stage.set('summary');
        }, 450);
      }, 360);
      return;
    }

    this.keeperFadingOut.set(true);
    this.fadeTimer = setTimeout(() => {
      this.stage.set('summary');
    }, 550);
  }

  private clearTimers(): void {
    if (this.dawnTimer) clearTimeout(this.dawnTimer);
    if (this.keeperTimer) clearTimeout(this.keeperTimer);
    if (this.slideInTimer) clearTimeout(this.slideInTimer);
    if (this.typeTimer) clearInterval(this.typeTimer);
    if (this.autoProceedTimer) clearTimeout(this.autoProceedTimer);
    if (this.fadeTimer) clearTimeout(this.fadeTimer);
    if (this.flashTimer) clearTimeout(this.flashTimer);
  }

  readonly badgeLabel = computed(() => {
    switch (this.ending()) {
      case 'all_saved':
        return 'True Ending • Dawn Reached';
      case 'escaped':
        return 'Ending • Survived the Night';
      default:
        return 'Game Over • Claimed by the Fog';
    }
  });

  readonly titleText = computed(() => {
    switch (this.ending()) {
      case 'all_saved':
        return 'รอดครบทุกคน';
      case 'escaped':
        return 'หนีรอดออกมาได้';
      default:
        return 'คุณปล่อยมันขึ้นมา...';
    }
  });

  readonly subtitleText = computed(() => {
    switch (this.ending()) {
      case 'all_saved':
        return 'แสงแรกของรุ่งสางสาดส่องลงบนผิวน้ำ คุณพาผู้รอดชีวิตทั้ง 10 คนกลับถึงท่าเรือที่บ้านอย่างปลอดภัย ไม่มีใครถูกทิ้งไว้ในหมอกอีกต่อไป';
      case 'escaped': {
        const saved = this.engine.survivorsSaved();
        if (saved === 0) {
          return 'คุณนำเรือกลับถึงท่าเรือที่บ้านเพียงลำพัง... แต่เสียงกระดานไม้ลั่นด้านหลังยังคงดังแว่วอยู่ในหมอกเช้า';
        }
        const missing = Math.max(0, 10 - saved);
        return `หัวเรือค่อยๆ เทียบท่าเรือที่บ้านท่ามกลางแสงเช้าพร้อมผู้รอดชีวิต ${saved} คน... แต่เสียงเรียกจากหมอกของอีก ${missing} คนยังคงดังก้องอยู่ในความทรงจำ`;
      }
      default:
        switch (this.engine.deathReason()) {
          case 'lift_too_late':
            return 'คุณกดแกะเชือกช้าไปเพียงเสี้ยววินาที น้ำหนักของเรือทำให้เชือกหลุดจากเสาหลักไม่ทัน ก่อนที่มันจะคว้าขอบเรือเอาไว้ได้';
          case 'empty_pier_timeout':
            return 'คุณจอดเรือรออยู่หน้าท่าเรือว่างเปล่านานเกิน 8 วินาที... ท่ามกลางความเงียบ บางสิ่งจึงพุ่งพรวดขึ้นมาจากใต้น้ำข้างเรือ';
          case 'stowaway_attack':
            return 'คุณเผลอรับ "บางสิ่ง" ที่ปลอมตัวแนบเนียนขึ้นมาบนเรือตั้งแต่ท่าก่อนหน้า... มันนั่งเงียบอยู่ข้างหลังคุณมาตลอดจนไฟตะเกียงดับลง';
          case 'dawn_timeout':
            return 'หมดเวลาก่อนรุ่งสาง หมอกดำกลืนกินลำเรือเที่ยวสุดท้ายไปจนหมดสิ้น';
          default:
            return 'สิ่งผิดปกติได้ก้าวข้ามเข้ามาบนเรือแล้ว เสียงระฆังเงียบหายไปพร้อมความมืดมิด';
        }
    }
  });
}
