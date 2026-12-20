import { Component, ElementRef, OnDestroy, ViewChild, computed, effect, inject } from '@angular/core';
import { ActiveActor, MAX_SURVIVORS } from '../../models/game.models';
import { AudioService } from '../../services/audio.service';
import { GameEngineService } from '../../services/game-engine.service';
import { AtmosphereParticlesComponent } from '../atmosphere-particles/atmosphere-particles.component';
import { RollingSmokeFogComponent } from '../rolling-smoke-fog/rolling-smoke-fog.component';

@Component({
  selector: 'app-game-scene',
  standalone: true,
  imports: [AtmosphereParticlesComponent, RollingSmokeFogComponent],
  template: `
    <div
      class="relative h-dvh w-screen overflow-hidden bg-[#050507] text-[#f4efe6]"
      [class.animate-shake-chase]="engine.shakeMode() === 'none' && engine.isRunnerChaseActive() && engine.lungeIntensity() < 0.45"
      [class.animate-shake-light]="engine.shakeMode() === 'light' && engine.lungeIntensity() < 0.45"
      [class.animate-shake-intense]="engine.lungeIntensity() >= 0.45 && engine.shakeMode() !== 'heavy'"
      [class.animate-shake-violent]="engine.shakeMode() === 'heavy'"
    >
      <!-- Hidden SVG Filter for Organic Horror Edge Distortion (eliminates sharp PNG cutout feel on ghosts!) -->
      <svg class="pointer-events-none fixed h-0 w-0" aria-hidden="true">
        <defs>
          <filter id="ghost-warp" x="-15%" y="-15%" width="130%" height="130%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.022 0.065"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="9"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <!-- LAYER 1: Aspect-Locked 16:9 Painted Pier Stage (guarantees pixel-exact sign & lantern alignment on ALL aspect ratios!) -->
      <div
        class="absolute inset-0 overflow-hidden transition-transform duration-[850ms] ease-out"
        [style.transform]="
          engine.transitionStage() === 'departing'
            ? 'scale(0.92)'
            : engine.transitionStage() === 'docking'
              ? 'scale(1.04)'
              : 'scale(1)'
        "
      >
        <div class="relative h-full w-full animate-boat-sway">
          <!-- 16:9 Cover Box centered in viewport so % coords match bg_pier.png 1:1 -->
          <div
            class="absolute top-1/2 left-1/2 aspect-video min-h-full min-w-full -translate-x-1/2 -translate-y-1/2"
          >
            <img
              src="assets/bg_pier.png"
              alt="ท่าเรือข้ามฟาก"
              class="h-full w-full object-fill transition-all duration-1000"
              [class.brightness-[0.82]]="engine.atmosphereStage() === 'early'"
              [class.brightness-[0.68]]="engine.atmosphereStage() === 'mid'"
              [class.brightness-[0.86]]="engine.atmosphereStage() === 'dawn'"
              [class.contrast-[1.08]]="true"
              draggable="false"
            />

            <!-- PIER 07-01: Pale Blue-Gold Dawn Horizon Glow behind distant trees/mist -->
            @if (engine.atmosphereStage() === 'dawn') {
              <div
                class="pointer-events-none absolute inset-x-0 top-[10%] h-[34%] opacity-75 transition-opacity duration-1000"
                style="background: radial-gradient(ellipse at 50% 62%, rgba(252, 206, 134, 0.28) 0%, rgba(132, 178, 224, 0.16) 45%, transparent 74%);"
              ></div>
            }

            <!-- PIER 20-15: Cool Misty Blue-Grey Atmosphere Wash -->
            @if (engine.atmosphereStage() === 'early') {
              <div
                class="pointer-events-none absolute inset-0 opacity-25"
                style="background: linear-gradient(to bottom, rgba(72, 108, 138, 0.28) 0%, transparent 60%);"
              ></div>
            }

            <!-- Dynamic Wooden Pier Sign Patch locked 1:1 to the left wooden plaque in bg_pier.png -->
            <div
              class="pointer-events-none absolute left-[22.9%] top-[57.1%] z-[4] flex h-[6.8%] w-[9.6%] items-center justify-center rounded-[2px] border border-[#1d140c]/85 shadow-[inset_0_1px_3px_rgba(0,0,0,0.65)] pier-sign-plaque"
              style="
                background: linear-gradient(170deg, #3e2e20 0%, #2f2217 55%, #231911 100%);
              "
            >
              <span
                class="select-none whitespace-nowrap text-[clamp(9px,1.3vw,20px)] font-medium tracking-wide text-[#e5c285] opacity-85 transition-opacity duration-300"
                [class.opacity-0]="engine.pierSignFading()"
                style="text-shadow: 0 1px 3px rgba(0, 0, 0, 0.95);"
              >
                ท่าเรือ {{ engine.pierNumber() }}
              </span>
            </div>

            <!-- Hanging Brass Oil Lantern Dynamic Glow (locked 1:1 over brass lantern at 42.8%, 29.8%) -->
            <div
              class="pointer-events-none absolute left-[35%] top-[19%] z-[5] h-[24%] w-[16%] rounded-full transition-opacity duration-200"
              [class.opacity-0]="engine.stowawayBlackout() || engine.lanternDoubleBlackout()"
              [class.animate-lantern-panic]="engine.ghostProximity() > 0.35 || engine.lanternFlicker()"
              [class.animate-lantern-flicker]="engine.ghostProximity() <= 0.35 && !engine.lanternFlicker()"
              [style.opacity]="engine.monkDimActive() ? 0.28 : 0.95 - engine.ghostProximity() * 0.45"
              style="background: radial-gradient(circle, rgba(255, 210, 118, 0.62) 0%, rgba(245, 165, 66, 0.26) 42%, transparent 72%);"
            ></div>

            <!-- Wet Wooden Plank Warm Lantern Reflection (foreground planks in front of bow) -->
            <div
              class="pointer-events-none absolute left-[36%] top-[54%] z-[5] h-[20%] w-[26%] rounded-full animate-water-shimmer"
              [style.opacity]="engine.stowawayBlackout() ? 0 : 0.48 - engine.ghostProximity() * 0.22"
              style="background: radial-gradient(ellipse at 50% 45%, rgba(255, 188, 92, 0.34) 0%, rgba(215, 130, 48, 0.12) 48%, transparent 75%);"
            ></div>
          </div>
        </div>
      </div>

      <!-- LAYER 1B: Boat Unmooring & Departure 4-Frame Sprite Sheet (cross-fades seamlessly into rowing video) -->
      <div
        class="pointer-events-none absolute inset-0 z-[57] flex items-end justify-center overflow-hidden transition-opacity duration-700 ease-in-out"
        [style.opacity]="
          engine.transitionStage() === 'rowing'
            ? 0
            : engine.isDeparting()
              ? 0.92
              : engine.isLiftingGangplank()
                ? 0.72
                : 0
        "
      >
        <div
          class="h-full w-full bg-no-repeat animate-boat-sway"
          [style.background-image]="'url(assets/bg_piersplit.png)'"
          [style.background-size]="'400% 100%'"
          [style.background-position-x]="departureSheetPosX()"
          [style.background-position-y]="'50%'"
          style="
            filter: brightness(0.76) contrast(1.1);
            mask-image: radial-gradient(ellipse at 50% 62%, rgba(0,0,0,0.96) 35%, rgba(0,0,0,0.65) 75%, rgba(0,0,0,0.25) 100%);
            -webkit-mask-image: radial-gradient(ellipse at 50% 62%, rgba(0,0,0,0.96) 35%, rgba(0,0,0,0.65) 75%, rgba(0,0,0,0.25) 100%);
          "
        ></div>
      </div>

      <!-- LAYER 2: Animated Water Ripples & Reflections (amber normally, blood red for ghost_lantern) -->
      <div class="pointer-events-none absolute bottom-[4%] left-0 z-[6] h-[44%] w-[34%] water-ripple-overlay opacity-70"></div>
      <div class="pointer-events-none absolute bottom-[4%] right-0 z-[6] h-[44%] w-[34%] water-ripple-overlay opacity-70" style="animation-direction: reverse; animation-duration: 5.4s;"></div>
      <div
        class="pointer-events-none absolute bottom-[6%] left-[2%] h-[42%] w-[34%] rounded-full transition-colors duration-700 animate-water-shimmer"
        [style.background]="
          engine.redWaterReflection()
            ? 'radial-gradient(ellipse at 55% 48%, rgba(220, 28, 38, 0.52) 0%, rgba(153, 12, 20, 0.24) 45%, transparent 74%)'
            : 'radial-gradient(ellipse at 55% 48%, rgba(245, 183, 98, 0.14) 0%, rgba(180, 120, 50, 0.05) 45%, transparent 74%)'
        "
      ></div>
      <div
        class="pointer-events-none absolute bottom-[6%] right-[2%] h-[42%] w-[34%] rounded-full transition-colors duration-700 animate-water-shimmer"
        [style.background]="
          engine.redWaterReflection()
            ? 'radial-gradient(ellipse at 45% 48%, rgba(220, 28, 38, 0.52) 0%, rgba(153, 12, 20, 0.24) 45%, transparent 74%)'
            : 'radial-gradient(ellipse at 45% 48%, rgba(245, 183, 98, 0.14) 0%, rgba(180, 120, 50, 0.05) 45%, transparent 74%)'
        "
      ></div>

      <!-- BACK DEPTH SMOKE LAYER (far cool blue-grey smoke behind foreground actors) -->
      <div class="pointer-events-none absolute inset-0 z-[8]">
        <app-rolling-smoke-fog
          [density]="engine.fogSurgeActive() ? 'surge' : 'normal'"
          tint="night"
          [layers]="[0]"
        />
      </div>

      <!-- LAYER 3: 4-Frame Sprite Sheet Entities Stage -->
      <div class="pointer-events-none absolute inset-0 overflow-hidden">
        @for (actor of visibleSortedActors(); track actor.uid) {
          <div
            class="absolute origin-bottom will-change-transform"
            [style.transition]="
              engine.isDeparting()
                ? 'transform 0.68s ease-in, opacity 0.68s ease-in, filter 0.68s ease-in'
                : 'opacity 140ms linear'
            "
            [style.z-index]="getActorZIndex(actor)"
            [style.bottom.%]="getActorBottomPct(actor)"
            [style.left]="getActorLeft(actor)"
            [style.right]="getActorRight(actor)"
            [style.opacity]="getActorOpacity(actor)"
            [style.transform]="getActorTransform(actor)"
            [style.filter]="getActorFilter(actor)"
          >
            <!-- Soft blurred Contact Shadow beneath feet (shrinks subtly as cue if short_shadow) -->
            @if (actor.entityId !== 'ghost_drowned') {
              <div
                class="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full"
                [style.width]="getContactShadowWidth(actor)"
                [style.height.px]="getContactShadowHeight(actor)"
                [style.opacity]="getContactShadowOpacity(actor)"
                style="
                  background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.92) 0%, rgba(0, 0, 0, 0.55) 48%, transparent 78%);
                  filter: blur(4px);
                "
              ></div>
            }

            <!-- Water ripples beneath Drowned Ghost -->
            @if (actor.entityId === 'ghost_drowned') {
              <div class="pointer-events-none absolute bottom-[4%] left-1/2 -translate-x-1/2">
                <div class="h-10 w-36 rounded-full border border-slate-200/45 animate-water-ripple sm:w-48"></div>
                <div
                  class="absolute inset-0 h-10 w-36 rounded-full border border-slate-200/35 animate-water-ripple sm:w-48"
                  style="animation-delay: 0.9s;"
                ></div>
              </div>
            }

            <!-- Crimson lantern aura for ghost_lantern -->
            @if (actor.entityId === 'ghost_lantern') {
              <div
                class="pointer-events-none absolute bottom-[18%] left-[12%] h-[42%] w-[46%] rounded-full opacity-85 animate-lantern-flicker"
                style="background: radial-gradient(circle, rgba(255, 54, 54, 0.58) 0%, rgba(190, 18, 28, 0.22) 48%, transparent 75%);"
              ></div>
            }

            <!-- Pulsing Dark Horror Shadow Aura behind revealed ghosts -->
            @if (actor.category === 'ghost' && actor.revealed && actor.progress >= 0.22) {
              <div
                class="pointer-events-none absolute inset-[-16%] -z-10 rounded-full animate-ghost-aura"
                [style.background]="
                  actor.lungeState === 'lunging'
                    ? 'radial-gradient(circle, rgba(110, 6, 14, 0.72) 0%, rgba(12, 4, 8, 0.55) 48%, transparent 74%)'
                    : 'radial-gradient(circle, rgba(6, 6, 12, 0.85) 0%, rgba(18, 12, 20, 0.45) 48%, transparent 74%)'
                "
              ></div>
            }

            <!-- Mid-Pier Transformation Black Mist Burst -->
            @if (actor.transformState === 'pausing' || actor.transformState === 'distorting') {
              <div
                class="pointer-events-none absolute inset-[-18%] z-20 rounded-full animate-transform-mist"
                style="background: radial-gradient(circle, rgba(8, 8, 12, 0.95) 0%, rgba(22, 16, 20, 0.72) 46%, transparent 74%);"
              ></div>
            }

            <!-- Gait & Transformation Distortion Wrapper -->
            <div class="relative flex items-end justify-center" [class]="getGaitClasses(actor)">
              <!-- Translucent Afterimage Ghost Trails (2-3 overlapping shadow echoes when revealed ghosts stalk/lunge) -->
              @if (actor.category === 'ghost' && actor.revealed && actor.progress >= 0.25) {
                <div
                  class="pointer-events-none absolute inset-0 select-none ghost-afterimage-a"
                  [class.sprite-sheet-4]="isSpriteAnimated(actor)"
                  [style.background-image]="'url(' + actor.currentSheetPath + ')'"
                  [style.background-size]="actor.gridRows === 2 ? '400% 200%' : '400% 100%'"
                  [style.background-repeat]="'no-repeat'"
                  [style.background-position-y]="getSpritePosY(actor)"
                  [style.background-position-x]="getStaticFramePosX(actor)"
                  [style.animation-duration]="actor.currentFrameDurationSec + 's'"
                  [style.height]="getActorHeightCss(actor)"
                  [style.aspect-ratio]="actor.currentFrameAspectRatio"
                  style="filter: brightness(0.28) contrast(1.8) blur(1.8px) hue-rotate(-14deg);"
                ></div>
                @if (actor.lungeState === 'lunging' || actor.progress >= 0.48) {
                  <div
                    class="pointer-events-none absolute inset-0 select-none ghost-afterimage-b"
                    [class.sprite-sheet-4]="isSpriteAnimated(actor)"
                    [style.background-image]="'url(' + actor.currentSheetPath + ')'"
                    [style.background-size]="actor.gridRows === 2 ? '400% 200%' : '400% 100%'"
                    [style.background-repeat]="'no-repeat'"
                    [style.background-position-y]="getSpritePosY(actor)"
                    [style.background-position-x]="getStaticFramePosX(actor)"
                    [style.animation-duration]="actor.currentFrameDurationSec + 's'"
                    [style.height]="getActorHeightCss(actor)"
                    [style.aspect-ratio]="actor.currentFrameAspectRatio"
                    style="filter: brightness(0.2) contrast(2) blur(3px);"
                  ></div>
                }
              }

              <!-- 4-Frame (4x1) or 8-Frame (4x2) Sprite Sheet Element -->
              <div
                class="relative z-10 select-none"
                [class.sprite-sheet-4]="isSpriteAnimated(actor)"
                [style.background-image]="'url(' + actor.currentSheetPath + ')'"
                [style.background-size]="actor.gridRows === 2 ? '400% 200%' : '400% 100%'"
                [style.background-repeat]="'no-repeat'"
                [style.background-position-y]="getSpritePosY(actor)"
                [style.background-position-x]="getStaticFramePosX(actor)"
                [style.animation-duration]="actor.currentFrameDurationSec + 's'"
                [style.height]="getActorHeightCss(actor)"
                [style.aspect-ratio]="actor.currentFrameAspectRatio"
                [style.transform]="getSpriteExtraTransform(actor)"
              ></div>
            </div>
          </div>
        }
      </div>

      <!-- DEPTH VOLUMETRIC ROLLING SMOKE (Mid & Foreground layers sweeping IN FRONT of legs & pier) -->
      <div class="pointer-events-none absolute inset-0 z-[48]">
        <app-rolling-smoke-fog
          [density]="engine.fogSurgeActive() ? 'surge' : 'normal'"
          tint="night"
          [layers]="[1, 2]"
        />
      </div>

      <!-- Canvas Rain & Warm Lantern Dust Particles -->
      <div class="pointer-events-none absolute inset-0 z-[50]">
        <app-atmosphere-particles [rainCount]="72" [dustCount]="32" />
      </div>

      <!-- Subtle Extra Mist Veil during Peak Fog Surge -->
      <div
        class="pointer-events-none absolute inset-0 z-[52] transition-opacity duration-500"
        [class.opacity-70]="engine.fogSurgeActive()"
        [class.opacity-0]="!engine.fogSurgeActive()"
        style="background: radial-gradient(ellipse at 50% 55%, rgba(168, 180, 192, 0.72) 0%, rgba(72, 84, 96, 0.55) 55%, rgba(14, 18, 24, 0.45) 100%);"
      ></div>

      <!-- Lagging Bow Lantern Glow (dims on flicker/monk, double-blackout on Mid-Pier Transform) -->
      <div
        class="pointer-events-none absolute inset-0 z-[54] transition-opacity duration-300"
        [class.opacity-10]="engine.lanternFlicker() && !engine.lanternDoubleBlackout()"
        [class.opacity-30]="engine.monkDimActive() && !engine.lanternFlicker() && !engine.lanternDoubleBlackout()"
        [class.animate-lantern-blackout]="engine.lanternDoubleBlackout()"
        [class.animate-lantern-flicker]="!engine.lanternFlicker() && !engine.lanternDoubleBlackout() && !engine.monkDimActive()"
      >
        <div
          class="absolute inset-0 animate-lantern-sway-lag"
          style="background: radial-gradient(circle at 50% 90%, rgba(255, 190, 90, 0.28) 0%, rgba(212, 128, 48, 0.1) 28%, transparent 58%);"
        ></div>
      </div>

      <!-- Departing Pier Stalker (non-lethal silhouette staring after the boat as it recedes) -->
      @if (engine.isDeparting() && engine.departingStalker(); as stalker) {
        <div
          class="pointer-events-none fixed bottom-[28%] left-1/2 z-[35] -translate-x-1/2 animate-fade-in-up"
        >
          <img
            [src]="stalker"
            alt="เงาบนท่าเรือ"
            class="h-[34dvh] max-h-[300px] w-auto object-contain"
            style="filter: brightness(0.14) contrast(1.4) blur(0.8px);"
            draggable="false"
          />
        </div>
      }

      <!-- 0.10s Subliminal Pale Ghost Face Flash in the Mist (psychological horror dread) -->
      @if (engine.subliminalFlash()) {
        <div class="pointer-events-none fixed inset-0 z-[58] flex items-center justify-center animate-subliminal-flash">
          <img
            src="assets/jumpscare_face.png"
            alt=""
            class="h-[78dvh] max-h-[680px] w-auto object-contain opacity-65 mix-blend-screen"
            style="filter: grayscale(1) contrast(1.85) brightness(0.75) blur(1.2px);"
            draggable="false"
          />
        </div>
      }

      <!-- Wet / Dark Edge-Creep Vignette when ghosts or drowned entity close in -->
      @if (engine.screenCreepIntensity() > 0.05) {
        <div
          class="pointer-events-none fixed inset-0 z-[57] animate-screen-creep transition-opacity duration-200"
          [style.opacity]="engine.screenCreepIntensity() * 0.92"
          style="
            background:
              radial-gradient(ellipse at 50% 50%, transparent 40%, rgba(16, 2, 6, 0.72) 82%, rgba(2, 0, 2, 0.96) 100%),
              radial-gradient(ellipse at 6% 85%, rgba(8, 12, 16, 0.85) 0%, transparent 28%),
              radial-gradient(ellipse at 94% 82%, rgba(8, 12, 16, 0.85) 0%, transparent 28%),
              radial-gradient(ellipse at 12% 18%, rgba(75, 4, 10, 0.45) 0%, transparent 26%),
              radial-gradient(ellipse at 88% 20%, rgba(75, 4, 10, 0.45) 0%, transparent 26%);
          "
        ></div>
      }

      <!-- Non-lethal Micro-Scare Edge Flash (0.16s during lantern flicker) -->
      @if (engine.microScare(); as ms) {
        <div
          class="pointer-events-none fixed bottom-0 z-[60] animate-hallucination-glimpse"
          [class.left-[-2%]]="ms.side === 'left'"
          [class.right-[-2%]]="ms.side === 'right'"
        >
          <img
            [src]="ms.sprite"
            alt="เงาแวบ"
            class="h-[68dvh] max-h-[560px] w-auto object-contain"
            style="filter: brightness(0.55) contrast(1.5) drop-shadow(0 0 22px rgba(210, 20, 30, 0.55));"
            draggable="false"
          />
        </div>
      }

      <!-- VHS Static Scanline Interference (triggered by ghost_sadeko) -->
      @if (engine.vhsStaticActive()) {
        <div class="pointer-events-none fixed inset-0 z-[55] vhs-scanlines mix-blend-screen"></div>
      }

      <!-- Brief Darkness Flash during Mid-Pier Lantern Double-Blackout -->
      @if (engine.lanternDoubleBlackout()) {
        <div class="pointer-events-none absolute inset-0 z-[55] bg-black/55 animate-lantern-blackout"></div>
      }

      <!-- Dynamic Red Vignette Pulse (escalates on Ghost Lunge, Panic Heartbeat, or Empty Pier) -->
      @if (
        engine.lungeIntensity() > 0 ||
        engine.panicLevel() > 0.35 ||
        engine.redWaterReflection() ||
        (engine.emptyPierTimer() !== null && engine.emptyPierTimer()! <= 5)
      ) {
        <div
          class="pointer-events-none absolute inset-0 z-[55] animate-pulse"
          [style.opacity]="
            engine.lungeIntensity() > 0
              ? 0.35 + engine.lungeIntensity() * 0.55
              : engine.panicLevel() > 0.35
                ? (engine.panicLevel() - 0.35) * 0.55
                : 0.35
          "
          style="background: radial-gradient(circle at 50% 50%, transparent 32%, rgba(210, 18, 28, 0.62) 100%);"
        ></div>
      }

      <!-- Peripheral Vignette -->
      <div
        class="pointer-events-none absolute inset-0 z-[56] transition-all duration-700"
        [style.background]="vignetteStyle()"
      ></div>

      <!-- Rescued Passengers Silhouettes & Small Lantern Dots Inside Boat Interior (grows with survivorsSaved) -->
      @if (engine.survivorsSaved() > 0) {
        <div class="pointer-events-none fixed inset-x-0 bottom-0 z-[53] flex justify-between px-4 pb-2 sm:px-14">
          <!-- Left Side Rescued Villagers -->
          <div class="flex items-end gap-1.5 sm:gap-2.5">
            @for (idx of leftBoatPassengers(); track idx) {
              <div class="relative flex flex-col items-center opacity-80 animate-fade-in-up">
                <div class="h-4 w-4 rounded-full bg-[#131519] shadow-[0_0_8px_rgba(245,183,98,0.22)] sm:h-5 sm:w-5"></div>
                <div class="-mt-0.5 h-6 w-7 rounded-t-full bg-[#111317] sm:h-8 sm:w-9"></div>
                <span class="absolute top-3 h-1.5 w-1.5 rounded-full bg-[#f5b762]/75 shadow-[0_0_8px_rgba(245,183,98,0.9)]"></span>
              </div>
            }
          </div>
          <!-- Right Side Rescued Villagers -->
          <div class="flex items-end gap-1.5 sm:gap-2.5">
            @for (idx of rightBoatPassengers(); track idx) {
              <div class="relative flex flex-col items-center opacity-80 animate-fade-in-up">
                <div class="h-4 w-4 rounded-full bg-[#131519] shadow-[0_0_8px_rgba(245,183,98,0.22)] sm:h-5 sm:w-5"></div>
                <div class="-mt-0.5 h-6 w-7 rounded-t-full bg-[#111317] sm:h-8 sm:w-9"></div>
                <span class="absolute top-3 h-1.5 w-1.5 rounded-full bg-[#f5b762]/75 shadow-[0_0_8px_rgba(245,183,98,0.9)]"></span>
              </div>
            }
          </div>
        </div>
      }

      <!-- Fake Blackout (0.4s) & Stowaway Ambush Pitch Black Layer -->
      @if (engine.fakeBlackoutActive() || engine.stowawayBlackout()) {
        <div class="pointer-events-none fixed inset-0 z-[68] bg-black"></div>
      }

      <!-- LAYER 7: Smooth Cross-Fade Rowing Video (/assets/switch3.mp4) -->
      <div
        class="pointer-events-none fixed inset-0 z-[65] flex flex-col items-center justify-center overflow-hidden bg-[#06090e] transition-opacity duration-[900ms] ease-in-out"
        [class.opacity-100]="engine.transitionStage() === 'rowing'"
        [class.opacity-0]="engine.transitionStage() !== 'rowing'"
      >
        <!-- Full-screen Rowing Clip -->
        <video
          #rowingVideo
          [muted]="true"
          muted
          playsinline
          preload="auto"
          class="absolute inset-0 h-full w-full object-cover object-center pointer-events-none brightness-[0.88] contrast-[1.05]"
        >
          <source src="assets/switch3.mp4" type="video/mp4" />
        </video>

        <!-- Rolling Smoke & Rain layered subtly over the rowing video -->
        <div class="pointer-events-none absolute inset-0 z-[2] opacity-55">
          <app-rolling-smoke-fog density="calm" tint="night" />
        </div>
        <div class="pointer-events-none absolute inset-0 z-[3] opacity-70">
          <app-atmosphere-particles [rainCount]="48" [dustCount]="16" />
        </div>

        <!-- Mid-Rowing Hallucination (brief eerie ghost silhouette peeking in fog!) -->
        @if (engine.rowingHallucination(); as hallu) {
          <div
            class="pointer-events-none absolute bottom-[18%] z-[4] animate-hallucination-glimpse"
            [class.left-[6%]]="hallu.side === 'left'"
            [class.right-[6%]]="hallu.side === 'right'"
          >
            <img
              [src]="hallu.sprite"
              alt="เงาในหมอก"
              class="h-[40dvh] max-h-[360px] w-auto object-contain"
              style="filter: brightness(0.28) contrast(1.3) blur(1.4px) drop-shadow(0 0 18px rgba(0,0,0,0.9));"
              draggable="false"
            />
          </div>
        }

        <!-- Vignette over rowing scene -->
        <div
          class="pointer-events-none absolute inset-0 z-[5]"
          style="background: radial-gradient(circle at 50% 48%, rgba(5, 7, 10, 0.1) 24%, rgba(5, 7, 10, 0.85) 100%);"
        ></div>

        <!-- Center Status Label & Smooth 3s Progress Bar -->
        <div
          class="relative z-10 mb-14 flex flex-col items-center text-center transition-all duration-700 ease-out"
          [class.opacity-100]="engine.transitionStage() === 'rowing'"
          [class.scale-100]="engine.transitionStage() === 'rowing'"
          [class.opacity-0]="engine.transitionStage() !== 'rowing'"
          [class.scale-95]="engine.transitionStage() !== 'rowing'"
        >
          <p class="text-xs font-light tracking-[0.28em] text-[#f5b762]/90 uppercase drop-shadow">
            กำลังพายเรือเข้าเทียบท่า...
          </p>
          <p class="mt-1.5 text-4xl font-semibold tracking-[0.16em] text-[#f4efe6] drop-shadow-[0_4px_20px_rgba(0,0,0,0.9)] sm:text-5xl">
            PIER {{ engine.transitionTargetPier().toString().padStart(2, '0') }}
          </p>

          @if (engine.transitionStage() === 'rowing') {
            <div class="mt-5 h-[3px] w-44 overflow-hidden rounded-full bg-[#f4efe6]/15 sm:w-56">
              <div class="h-full w-full rounded-full bg-[#f5b762]/85 animate-docking-bar"></div>
            </div>
          }
        </div>
      </div>

      <!-- MINIMAL HUD (Cross-Device Safe Area Padding, No Entity Codex) -->
      <div class="pointer-events-none fixed inset-0 z-[70] flex flex-col justify-between safe-hud-padding sm:p-6">
        <!-- Top Row -->
        <div class="flex items-start justify-between gap-3">
          <!-- Top-Left: PIER & Survivors -->
          <div class="flex flex-col gap-1.5 rounded-sm border border-[#f4efe6]/18 bg-black/68 px-3.5 py-2.5 backdrop-blur-sm sm:px-4 sm:py-3">
            <div class="flex items-baseline gap-2.5">
              <span class="text-[11px] font-light tracking-[0.26em] text-[#f4efe6]/60 uppercase">PIER</span>
              <span
                class="text-2xl font-semibold leading-none tracking-wider transition-transform sm:text-3xl"
                [class.text-[#f5b762]]="!engine.hudPierGlitch()"
                [class.text-[#ff5964]]="!!engine.hudPierGlitch()"
                [class.rotate-180]="engine.hudPierGlitch() === 'upside_down'"
              >
                @if (engine.hudPierGlitch() === '00') {
                  00
                } @else if (engine.hudPierGlitch() === '??') {
                  ??
                } @else {
                  {{ engine.pierNumber().toString().padStart(2, '0') }}
                }
              </span>
              <span class="text-[11px] font-light text-[#f4efe6]/45">/ 20</span>
            </div>

            <div class="flex items-center gap-2">
              <span class="text-xs font-light text-[#f4efe6]/75">ผู้รอดชีวิต</span>
              <span
                class="text-sm font-medium"
                [class.text-[#f4efe6]]="!engine.hudSurvivorGlitch()"
                [class.text-[#ff5964]]="engine.hudSurvivorGlitch()"
                [class.animate-pulse]="engine.hudSurvivorGlitch()"
              >
                {{ engine.hudSurvivorGlitch() ? '??' : engine.survivorsSaved() }}/{{ maxSurvivors }}
              </span>
            </div>

            <div class="flex items-center gap-1">
              @for (pip of survivorPips; track pip) {
                <span
                  class="h-1.5 w-3 rounded-[1px] transition-all duration-300 sm:w-3.5"
                  [class.bg-[#f5b762]]="pip < engine.survivorsSaved()"
                  [class.bg-[#f4efe6]/18]="pip >= engine.survivorsSaved()"
                ></span>
              }
            </div>

            <div class="text-[10px] font-light text-[#f4efe6]/52 sm:text-[11px]">
              ดีเลย์แกะเชือก:
              <span
                class="font-medium tabular-nums"
                [class.text-[#f4efe6]/80]="engine.survivorsSaved() < 5"
                [class.text-[#f5b762]]="engine.survivorsSaved() >= 5 && engine.survivorsSaved() < 8"
                [class.text-[#ff6b72]]="engine.survivorsSaved() >= 8"
              >
                {{ (engine.liftDelayMs() / 1000).toFixed(2) }} วิ
              </span>
            </div>
          </div>

          <!-- Top-Right: Countdown + Mute -->
          <div class="pointer-events-auto flex flex-col items-end gap-2">
            <div class="flex items-center gap-2">
              <div class="flex items-center gap-2 rounded-sm border border-[#f4efe6]/18 bg-black/68 px-3 py-2 backdrop-blur-sm">
                <span class="hidden text-[11px] font-light text-[#f4efe6]/60 sm:inline">ก่อนรุ่งสาง</span>
                <span
                  class="text-base font-medium tabular-nums tracking-wider sm:text-lg"
                  [class.text-[#f4efe6]]="engine.dawnTimeRemaining() > 45 && !engine.hudTimeReversed()"
                  [class.text-[#ff5964]]="engine.dawnTimeRemaining() <= 45 || engine.hudTimeReversed()"
                  [class.animate-pulse]="engine.dawnTimeRemaining() <= 20 || engine.hudTimeReversed()"
                >
                  {{ formattedDawnTime() }}
                </span>
              </div>

              <button
                type="button"
                (click)="audio.toggleMute()"
                class="flex h-[38px] w-[38px] items-center justify-center rounded-sm border border-[#f4efe6]/18 bg-black/68 text-[#f4efe6]/85 backdrop-blur-sm transition hover:border-[#f4efe6]/50 hover:text-white cursor-pointer"
                [attr.aria-label]="audio.isMuted() ? 'เปิดเสียง' : 'ปิดเสียง'"
                [title]="audio.isMuted() ? 'เปิดเสียง' : 'ปิดเสียง'"
              >
                @if (audio.isMuted()) {
                  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M23 9l-6 6M17 9l6 6" />
                  </svg>
                } @else {
                  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  </svg>
                }
              </button>
            </div>

            @if (engine.emptyPierTimer() !== null && engine.emptyPierTimer()! <= 5.0) {
              <div class="rounded-sm border border-[#d4262f] bg-[#2a0507]/90 px-3 py-1.5 text-xs font-medium text-[#ff9ea3] animate-danger-pulse">
                ท่าเรือว่างเปล่า! รีบออกเรือ ({{ engine.emptyPierTimer()!.toFixed(1) }} วิ)
              </div>
            }
          </div>
        </div>

        <!-- Center Status Banner -->
        <div class="pointer-events-none flex flex-col items-center">
          @if (engine.statusBanner(); as banner) {
            <div
              class="rounded-sm border px-5 py-2 text-sm font-medium tracking-wide backdrop-blur-sm animate-fade-in-up sm:text-base"
              [class.border-[#f5b762]/70]="banner.tone === 'safe'"
              [class.bg-black/75]="banner.tone === 'safe' || banner.tone === 'info'"
              [class.text-[#ffe0a8]]="banner.tone === 'safe'"
              [class.border-[#d4262f]]="banner.tone === 'danger'"
              [class.bg-[#2c0508]/88]="banner.tone === 'danger'"
              [class.text-[#ff858b]]="banner.tone === 'danger'"
              [class.border-[#f4efe6]/30]="banner.tone === 'info'"
              [class.text-[#f4efe6]]="banner.tone === 'info'"
            >
              {{ banner.text }}
            </div>
          }
        </div>

        <!-- Bottom-Center: Panicked Voice Subtitle + Single Primary Control Button (touch-friendly across all devices) -->
        <div class="pointer-events-auto flex flex-col items-center gap-2.5 pb-1 sm:pb-2 animate-hud-sway">
          @if (engine.voiceReaction(); as reaction) {
            <div
              class="pointer-events-none max-w-md rounded-sm border px-4 py-1.5 text-center text-sm font-medium tracking-wide backdrop-blur-md animate-fade-in-up sm:text-base"
              [class.border-[#ff5964]/65]="reaction.mood === 'panic' || reaction.mood === 'scream'"
              [class.bg-[#1f0407]/85]="reaction.mood === 'panic' || reaction.mood === 'scream'"
              [class.text-[#ffdede]]="reaction.mood === 'panic' || reaction.mood === 'scream'"
              [class.border-[#f4efe6]/25]="reaction.mood === 'dread'"
              [class.bg-black/78]="reaction.mood === 'dread'"
              [class.text-[#e8dfd1]]="reaction.mood === 'dread'"
              style="text-shadow: 0 2px 10px rgba(0, 0, 0, 0.95);"
            >
              “{{ reaction.text }}”
            </div>
          }

          <button
            type="button"
            (click)="engine.triggerRaiseGangplank()"
            [disabled]="
              engine.isLiftingGangplank() ||
              engine.isDeparting() ||
              engine.isTransitioningPier() ||
              engine.transitionStage() !== 'idle'
            "
            class="relative min-h-[56px] w-full max-w-sm overflow-hidden rounded-sm border border-[#f4efe6]/60 bg-black/82 px-5 py-3.5 text-center text-base font-medium tracking-wider text-[#f4efe6] shadow-[0_10px_35px_rgba(0,0,0,0.85)] backdrop-blur-md transition hover:border-[#f5b762] hover:text-[#f5b762] active:scale-[0.97] disabled:cursor-wait disabled:opacity-90 cursor-pointer sm:px-6 sm:py-4 sm:text-lg"
          >
            @if (engine.isLiftingGangplank() || engine.isDeparting()) {
              <div
                class="pointer-events-none absolute inset-y-0 left-0 bg-[#f5b762]/30 transition-[width] duration-75"
                [style.width.%]="engine.isDeparting() ? 100 : engine.liftProgress() * 100"
              ></div>
            }

            <span class="relative z-10 flex items-center justify-center gap-2">
              @if (engine.transitionStage() === 'docking') {
                <span>กำลังเทียบท่า PIER {{ engine.pierNumber().toString().padStart(2, '0') }}...</span>
              } @else if (engine.isDeparting() || engine.transitionStage() === 'rowing') {
                <span>กำลังพายเรือฝ่าหมอก...</span>
              } @else if (engine.isLiftingGangplank()) {
                <span>กำลังแกะเชือก... ({{ (engine.liftProgress() * 100).toFixed(0) }}%)</span>
              } @else if (engine.hudButtonGlitch(); as glitchLabel) {
                <span class="text-[#ff6b72] animate-pulse">{{ glitchLabel }}</span>
              } @else {
                <span>แกะเชือก / ออกเรือ</span>
                <span class="hidden rounded border border-[#f4efe6]/35 px-1.5 py-0.5 text-[11px] font-light tracking-widest text-[#f4efe6]/80 sm:inline">
                  SPACE
                </span>
              }
            </span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class GameSceneComponent implements OnDestroy {
  readonly engine = inject(GameEngineService);
  readonly audio = inject(AudioService);

  @ViewChild('rowingVideo') private rowingVideoRef?: ElementRef<HTMLVideoElement>;

  readonly maxSurvivors = MAX_SURVIVORS;
  readonly survivorPips = Array.from({ length: MAX_SURVIVORS }, (_, i) => i);

  private readonly framePositions = ['0%', '33.3333%', '66.6667%', '100%'];

  constructor() {
    effect(() => {
      const stage = this.engine.transitionStage();
      const video = this.rowingVideoRef?.nativeElement;
      if (!video) return;

      if (stage === 'rowing' || stage === 'departing') {
        if (video.paused) {
          video.muted = true;
          video.currentTime = 0;
          video.play().catch(() => {});
        }
      } else if (stage === 'idle') {
        video.pause();
      }
    });
  }

  ngOnDestroy(): void {
    const video = this.rowingVideoRef?.nativeElement;
    if (video) {
      video.pause();
    }
  }

  readonly visibleSortedActors = computed(() =>
    this.engine
      .actors()
      .filter((a) => a.visible && !a.boarded)
      .sort((a, b) => a.progress - b.progress),
  );

  readonly formattedDawnTime = computed(() => {
    const total = Math.ceil(this.engine.dawnTimeRemaining());
    const min = Math.floor(total / 60);
    const sec = total % 60;
    return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`;
  });

  readonly leftBoatPassengers = computed(() => {
    const count = Math.ceil(this.engine.survivorsSaved() / 2);
    return Array.from({ length: count }, (_, i) => i);
  });

  readonly rightBoatPassengers = computed(() => {
    const count = Math.floor(this.engine.survivorsSaved() / 2);
    return Array.from({ length: count }, (_, i) => i);
  });

  readonly vignetteStyle = computed(() => {
    const weight = this.engine.survivorsSaved() / MAX_SURVIVORS;
    const panic = this.engine.panicLevel();
    const stageDarkness = this.engine.atmosphereStage() === 'mid' ? 0.14 : 0;
    const clearStop = Math.round(26 - panic * 10 - (this.engine.atmosphereStage() === 'mid' ? 6 : 0));
    const midOpacity = Math.min(0.52, 0.14 + weight * 0.14 + panic * 0.18 + stageDarkness).toFixed(2);
    const edgeOpacity = Math.min(0.97, 0.78 + weight * 0.12 + panic * 0.1 + stageDarkness * 0.5).toFixed(2);
    return `radial-gradient(circle at 50% 48%, rgba(5, 5, 7, 0) ${clearStop}%, rgba(5, 5, 7, ${midOpacity}) 58%, rgba(5, 5, 7, ${edgeOpacity}) 100%)`;
  });

  // Steps through /assets/bg_piersplit.png (4 frames: 0% -> 33.3333% -> 66.6667% -> 100%)
  readonly departureSheetPosX = computed(() => {
    if (this.engine.isDeparting()) return '100%';
    const p = this.engine.liftProgress();
    if (p < 0.34) return '0%';
    if (p < 0.68) return '33.3333%';
    return '66.6667%';
  });

  isSpriteAnimated(actor: ActiveActor): boolean {
    if (actor.entityId === 'ghost_blink') return false;
    if (actor.gridRows === 2) return false; // 4x2 sheets use explicit row/col poses
    if (actor.transformState === 'pausing') return false;
    return true;
  }

  getSpritePosY(actor: ActiveActor): string {
    if (actor.gridRows === 2) {
      return actor.customFrameRow === 1 ? '100%' : '0%';
    }
    return '50%';
  }

  getStaticFramePosX(actor: ActiveActor): string {
    if (actor.entityId === 'ghost_blink') {
      return this.framePositions[actor.blinkFrameIndex % 4];
    }
    if (actor.gridRows === 2 && actor.customFrameCol !== undefined) {
      return this.framePositions[actor.customFrameCol % 4];
    }
    return '0%';
  }

  getActorZIndex(actor: ActiveActor): number {
    return 10 + Math.round(actor.progress * 30);
  }

  // Non-linear Exponential Perspective matched to new bg_pier.png walkway:
  // Far dark fog vanishing point = bottom 70% -> Pier front planks behind bow post = bottom 28%
  getActorBottomPct(actor: ActiveActor): number {
    const p = Math.pow(actor.progress, 1.85);
    if (actor.entityId === 'ghost_crawler_hand') {
      return 44 - p * 20;
    }
    if (actor.entityId === 'ghost_drowned') {
      return 38 - p * 20;
    }
    return 70 - p * 42;
  }

  getActorLeft(actor: ActiveActor): string | null {
    if (actor.side === 'left') {
      return actor.entityId === 'ghost_drowned' ? '7%' : '22%';
    }
    if (actor.side === 'right') {
      return null;
    }
    return `${50 + actor.horizontalOffsetPct}%`;
  }

  getActorRight(actor: ActiveActor): string | null {
    if (actor.side === 'right') {
      return actor.entityId === 'ghost_drowned' ? '7%' : '22%';
    }
    return null;
  }

  // Subtle cue: disguised mimic with 'short_shadow' has an abnormally narrow shadow!
  getContactShadowWidth(actor: ActiveActor): string {
    if (
      actor.isDisguisedMimic &&
      actor.transformState === 'none' &&
      actor.subtleCueActive &&
      actor.subtleCueType === 'short_shadow'
    ) {
      return '26%';
    }
    return actor.currentFrameAspectRatio < 0.7 ? '76%' : '46%';
  }

  // Contact shadow lives inside the scaled actor container -> scales proportionally with feet!
  getContactShadowHeight(actor: ActiveActor): number {
    return Math.round(18 + actor.progress * 18);
  }

  getContactShadowOpacity(actor: ActiveActor): number {
    return Number((0.35 + actor.progress * 0.55).toFixed(2));
  }

  getGaitClasses(actor: ActiveActor): string {
    const classes: string[] = [];

    if (actor.transformState === 'pausing' || actor.lungeState === 'telegraph') {
      return 'animate-subtle-cue-twitch';
    }
    if (actor.transformState === 'distorting') {
      classes.push('animate-transform-distortion');
    }
    if (actor.lungeState === 'lunging') {
      classes.push('gait-ghost-lunge');
      return classes.join(' ');
    }

    if (
      actor.isDisguisedMimic &&
      actor.transformState === 'none' &&
      actor.subtleCueActive &&
      actor.subtleCueType === 'micro_twitch'
    ) {
      classes.push('animate-subtle-cue-twitch');
    }

    if (
      (actor.entityId === 'ghost_spiral' || actor.entityId === 'ghost_hunchback') &&
      actor.revealed
    ) {
      classes.push('gait-stutter');
    } else if (
      actor.category === 'ghost' &&
      actor.revealed &&
      (actor.entityId === 'ghost_headless' ||
        actor.entityId === 'ghost_mask' ||
        actor.entityId === 'ghost_twins' ||
        actor.entityId === 'ghost_jhorror' ||
        actor.entityId === 'ghost_sadeko' ||
        actor.entityId === 'ghost_monk')
    ) {
      // Uncanny 12fps stop-motion supernatural snaps (far scarier than smooth walking!)
      classes.push('gait-uncanny-stopmotion');
    } else if (
      actor.category === 'ghost' &&
      actor.revealed &&
      actor.motionStyle !== 'crawl' &&
      actor.motionStyle !== 'rise' &&
      actor.motionStyle !== 'still'
    ) {
      classes.push('gait-ghost-stalk');
    } else if (actor.motionStyle === 'walk') {
      classes.push('gait-walk');
    } else if (actor.motionStyle === 'slow') {
      classes.push('gait-slow');
    } else if (actor.motionStyle === 'limp') {
      classes.push('gait-limp');
    } else if (actor.motionStyle === 'run') {
      classes.push('gait-run');
    } else if (actor.motionStyle === 'crawl') {
      classes.push('gait-crawl');
    } else if (actor.motionStyle === 'rise') {
      classes.push('gait-rise');
    }

    if (actor.glitching) {
      classes.push('animate-glitch-twitch');
    }
    if (actor.entityId === 'ghost_hunchback' && actor.revealed) {
      classes.push('animate-hunch-stretch');
    }
    return classes.join(' ');
  }

  // Smooth fade-in from dark fog mouth (0.0 -> 0.16), then clear approach
  getActorOpacity(actor: ActiveActor): number {
    if (this.engine.isDeparting()) {
      return 0.1;
    }
    if (actor.fogSkipTimer && actor.fogSkipTimer > 0) {
      return 0;
    }
    if (actor.entityId === 'ghost_blink' && actor.blinkPhase === 'obscured') {
      return 0.16;
    }
    if (actor.progress <= 0.16) {
      const t = actor.progress / 0.16;
      return Number((0.05 + t * 0.45).toFixed(3));
    }
    if (actor.progress <= 0.5) {
      const t = (actor.progress - 0.16) / 0.34;
      return Number((0.5 + t * 0.42).toFixed(3));
    }
    const t = (actor.progress - 0.5) / 0.5;
    return Number((0.92 + t * 0.08).toFixed(3));
  }

  // Exponential Perspective Scale: 0.08 (deep fog) -> ~0.37 (mid) -> 1.12 (at boat bow)
  getActorTransform(actor: ActiveActor): string {
    const p = Math.pow(actor.progress, 1.85);
    const baseScale = 0.08 + p * 1.04;
    const scale = this.engine.isDeparting() ? baseScale * 0.52 : baseScale;
    const stretch = actor.entityId === 'ghost_hunchback' && actor.revealed ? actor.stretchY : 1;
    if (actor.side === 'center') {
      return `translateX(-50%) scale(${scale.toFixed(3)}, ${(scale * stretch).toFixed(3)})`;
    }
    return `scale(${scale.toFixed(3)})`;
  }

  // Dynamic Lighting Filter:
  // 0.0 -> deep dark fog (brightness 0.08, blur 2.0px)
  // 0.5 -> mid pier (brightness 0.52, blur 0.35px)
  // 1.0 -> at boat bow (brightness 0.86, blur 0px) + warm side bow-lantern glow
  getActorFilter(actor: ActiveActor): string {
    if (this.engine.isDeparting()) {
      return 'brightness(0.14) contrast(1.1) saturate(0.16) blur(2.6px)';
    }

    const prog = actor.progress;
    if (prog <= 0.5) {
      const t = prog / 0.5;
      const brightness = (0.08 + t * 0.44).toFixed(3);
      const contrast = (1.14 - t * 0.06).toFixed(3);
      const saturate = (0.15 + t * 0.38).toFixed(3);
      const blur = (2.0 - t * 1.65).toFixed(2);
      return `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) blur(${blur}px)`;
    }

    const t = (prog - 0.5) / 0.5;
    const isRevealedGhost = actor.category === 'ghost' && actor.revealed;
    const brightness = (0.52 + t * (isRevealedGhost ? 0.24 : 0.34)).toFixed(3);
    const contrast = (
      (isRevealedGhost ? 1.32 : 1.08) +
      (actor.lungeState === 'lunging' ? 0.22 : 0)
    ).toFixed(3);
    const saturate = (isRevealedGhost ? 0.38 : 0.53 + t * 0.25).toFixed(3);
    const blur = (0.35 - t * 0.35 + (actor.lungeState === 'lunging' ? 0.45 : 0)).toFixed(2);
    const rimAlpha = (0.08 + t * 0.24).toFixed(3);
    const ghostRim =
      isRevealedGhost && actor.lungeState === 'lunging'
        ? `drop-shadow(0 0 18px rgba(210, 18, 28, 0.72))`
        : `drop-shadow(-4px 0 9px rgba(255, 190, 90, ${rimAlpha}))`;
    const svgWarp =
      isRevealedGhost && (actor.lungeState === 'lunging' || actor.transformState === 'distorting' || prog >= 0.48)
        ? ' url(#ghost-warp)'
        : '';
    return `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) blur(${blur}px) ${ghostRim} drop-shadow(0 12px 22px rgba(0, 0, 0, 0.9))${svgWarp}`;
  }

  // Responsive height across mobile portrait, mobile landscape, tablets & wide monitors
  getActorHeightCss(actor: ActiveActor): string {
    const baseVh = Math.round(52 * actor.baseHeightRatio);
    const minPx = Math.round(170 * actor.baseHeightRatio);
    const maxPx = Math.round(470 * actor.baseHeightRatio);
    return `clamp(${minPx}px, ${baseVh}dvh, ${maxPx}px)`;
  }

  getSpriteExtraTransform(actor: ActiveActor): string | null {
    if (actor.entityId === 'ghost_crawler_hand' && actor.side === 'right') {
      return 'scaleX(-1)';
    }
    return null;
  }
}
