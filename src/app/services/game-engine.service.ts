import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ALL_PRELOAD_ASSETS,
  ActiveActor,
  DeathReason,
  EMPTY_PIER_LIMIT_SEC,
  ENTITY_MAP,
  EndingType,
  EntityId,
  FINAL_PIER,
  GamePhase,
  MAX_SURVIVORS,
  MotionStyle,
  PierActorPlan,
  PierPlan,
  START_PIER,
  StatusBanner,
  SubtleCueType,
  VOYAGE_TIME_LIMIT_SEC,
} from '../models/game.models';
import { AudioService, VoiceClipId } from './audio.service';

@Injectable({ providedIn: 'root' })
export class GameEngineService {
  private readonly audio = inject(AudioService);

  // Core game state signals
  readonly phase = signal<GamePhase>('title');
  readonly pierNumber = signal(START_PIER);
  readonly survivorsSaved = signal(0);
  readonly dawnTimeRemaining = signal(VOYAGE_TIME_LIMIT_SEC);
  readonly emptyPierTimer = signal<number | null>(null);
  readonly isDeparting = signal(false);
  readonly isTransitioningPier = signal(false);
  readonly transitionStage = signal<'idle' | 'departing' | 'rowing' | 'docking'>('idle');
  readonly transitionTargetPier = signal(START_PIER);
  readonly isLiftingGangplank = signal(false);
  readonly liftProgress = signal(0);

  // Boat weight delay: 0.90s (0 saved) up to 1.50s (10 saved)
  readonly liftDelayMs = computed(
    () => 900 + Math.round((Math.min(this.survivorsSaved(), MAX_SURVIVORS) / MAX_SURVIVORS) * 600),
  );

  // Live actors on screen
  readonly actors = signal<ActiveActor[]>([]);

  // Atmospheric effects
  readonly fogSurgeActive = signal(false);
  readonly lanternFlicker = signal(false);
  readonly lanternDoubleBlackout = signal(false);
  readonly vhsStaticActive = signal(false);
  readonly monkDimActive = signal(false);
  readonly shakeMode = signal<'none' | 'light' | 'heavy'>('none');
  readonly statusBanner = signal<StatusBanner | null>(null);
  readonly voiceReaction = signal<{ text: string; mood: 'panic' | 'dread' | 'scream' } | null>(null);

  // Smooth continuous rowing phase (0..4) for cross-fading /assets/switch.png
  readonly rowingPhase = signal(0);

  // Mid-Rowing Hallucination (brief non-lethal ghost peek in fog during rowing)
  readonly rowingHallucination = signal<{ sprite: string; side: 'left' | 'right' } | null>(null);

  // Micro-scare side-edge face flash (non-lethal 0.16s scare during flicker)
  readonly microScare = signal<{ sprite: string; side: 'left' | 'right' } | null>(null);

  // 0.09s Subliminal pale ghost face flash in the fog during flicker
  readonly subliminalFlash = signal<boolean>(false);

  // Wet/dark screen-edge creep intensity (0..1) when revealed ghosts or drowned ghost close in
  readonly screenCreepIntensity = computed(() => {
    let maxVal = 0;
    for (const a of this.actors()) {
      if (!a.visible || a.boarded || a.category !== 'ghost' || !a.revealed) continue;
      if (a.progress >= 0.4) {
        const val = Math.min(1, (a.progress - 0.4) / 0.55);
        if (val > maxVal) maxVal = val;
      }
    }
    return maxVal;
  });

  // Departing Pier Stalker (non-lethal silhouette watching as boat recedes)
  readonly departingStalker = signal<string | null>(null);

  // Panic & Heartbeat level (0..1) — rises on lunges/close calls, eases when saving survivors
  readonly panicLevel = signal(0);

  // Live closest ghost proximity (0..1) for brass lantern dimming/flickering
  readonly ghostProximity = signal(0);

  // Pier sign smooth fade pulse on arrival
  readonly pierSignFading = signal(false);

  // Fake Blackout (0.4s sudden pitch black + close wood creak)
  readonly fakeBlackoutActive = signal(false);

  // 4th Wall HUD Horror Glitches
  readonly hudPierGlitch = signal<'00' | '??' | 'upside_down' | null>(null);
  readonly hudSurvivorGlitch = signal(false);
  readonly hudTimeReversed = signal(false);
  readonly hudButtonGlitch = signal<'อย่าปล่อยมันขึ้นมา' | 'มองข้างหลัง' | null>(null);

  // Stowaway Imposter state (delayed ambush 1-2 piers later!)
  readonly stowawayBlackout = signal(false);

  // 3-Stage Atmosphere Progression (PIER 20-15 / 14-08 / 07-01)
  readonly atmosphereStage = computed<'early' | 'mid' | 'dawn'>(() => {
    const p = this.pierNumber();
    if (p >= 15) return 'early';
    if (p >= 8) return 'mid';
    return 'dawn';
  });

  // Red water reflection when ghost_lantern is present
  readonly redWaterReflection = computed(() =>
    this.actors().some((a) => a.entityId === 'ghost_lantern' && a.visible && !a.boarded),
  );

  // Subtle screen shake while runner ghost is actively chasing
  readonly isRunnerChaseActive = computed(() =>
    this.actors().some((a) => a.entityId === 'ghost_runner_chase' && a.visible && !a.boarded),
  );

  // Lunge intensity (0..1) driving red vignette pulse, chromatic glitch & escalating shake
  readonly lungeIntensity = computed(() => {
    let maxIntensity = 0;
    for (const a of this.actors()) {
      if (!a.visible || a.boarded || a.category !== 'ghost') continue;
      if (a.lungeState === 'lunging') {
        const val = Math.min(1, 0.35 + ((a.progress - 0.5) / 0.5) * 0.65);
        if (val > maxIntensity) maxIntensity = val;
      } else if (a.lungeState === 'telegraph') {
        if (0.35 > maxIntensity) maxIntensity = 0.35;
      }
    }
    return maxIntensity;
  });

  // Ending state
  readonly endingType = signal<EndingType | null>(null);
  readonly deathReason = signal<DeathReason | null>(null);
  readonly killerEntityId = signal<EntityId | null>(null);
  readonly killerEntity = computed(() => {
    const id = this.killerEntityId();
    return id ? ENTITY_MAP[id] : null;
  });

  // Voyage stats
  readonly piersCleared = signal(0);
  readonly ghostsAvoided = signal(0);

  // Runtime internals
  private voyagePlan: PierPlan[] = [];
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private uidCounter = 1;
  private currentPierKind: PierPlan['kind'] = 'solo_survivor';

  // Timers
  private fogCooldown = 4.6;
  private fogRemaining = 0;
  private flickerRemaining = 0;
  private blackoutRemaining = 0;
  private vhsRemaining = 0;
  private vhsCooldown = 1.2;
  private monkChantPlayed = false;
  private flutterCooldown = 0.7;
  private whisperCooldown = 9.0;
  private microScareCooldown = 12.0;
  private hudGlitchCooldown = 6.5;
  private fakeBlackoutUsedThisPier = false;
  private stowawayOnBoard = false;
  private stowawayPiersLeft = 0;
  private stowawayAmbushTimer: number | null = null;
  private microScareTimeout: ReturnType<typeof setTimeout> | null = null;
  private subliminalTimeout: ReturnType<typeof setTimeout> | null = null;
  private subliminalCooldown = 8.5;
  private hudGlitchTimeout: ReturnType<typeof setTimeout> | null = null;
  private fakeBlackoutTimeout: ReturnType<typeof setTimeout> | null = null;
  private pierSignTimeout: ReturnType<typeof setTimeout> | null = null;
  private stowawayAmbushTimeout: ReturnType<typeof setTimeout> | null = null;
  private footstepTimer = 0.5;
  private soloDepartTimer: number | null = null;
  private bannerTimeout: ReturnType<typeof setTimeout> | null = null;
  private voiceReactionTimeout: ReturnType<typeof setTimeout> | null = null;
  private transitionTimeout: ReturnType<typeof setTimeout> | null = null;
  private rowingAudioTimers: Array<ReturnType<typeof setTimeout>> = [];
  private jumpscareTimeout: ReturnType<typeof setTimeout> | null = null;
  private revealShakeTimeout: ReturnType<typeof setTimeout> | null = null;
  private preloaded = false;

  constructor() {
    this.preloadAssets();
  }

  private preloadAssets(): void {
    if (this.preloaded || typeof Image === 'undefined') return;
    this.preloaded = true;
    for (const src of ALL_PRELOAD_ASSETS) {
      const img = new Image();
      img.src = src;
    }
  }

  startFromTitle(): void {
    this.audio.unlock();
    this.audio.startAmbience('intro');
    this.clearTimers();
    this.phase.set('intro');
  }

  finishIntroAndStartGame(): void {
    this.startNewGame();
  }

  startNewGame(): void {
    this.clearTimers();
    this.stopLoop();

    this.audio.unlock();
    this.audio.startAmbience('game');
    this.audio.setDangerProximity(0);

    this.pierNumber.set(START_PIER);
    this.survivorsSaved.set(0);
    this.dawnTimeRemaining.set(VOYAGE_TIME_LIMIT_SEC);
    this.emptyPierTimer.set(null);
    this.isDeparting.set(false);
    this.isTransitioningPier.set(false);
    this.transitionStage.set('idle');
    this.isLiftingGangplank.set(false);
    this.liftProgress.set(0);
    this.fogSurgeActive.set(false);
    this.lanternFlicker.set(false);
    this.lanternDoubleBlackout.set(false);
    this.vhsStaticActive.set(false);
    this.monkDimActive.set(false);
    this.rowingPhase.set(0);
    this.rowingHallucination.set(null);
    this.microScare.set(null);
    this.subliminalFlash.set(false);
    this.departingStalker.set(null);
    this.panicLevel.set(0);
    this.ghostProximity.set(0);
    this.fakeBlackoutActive.set(false);
    this.stowawayBlackout.set(false);
    this.hudPierGlitch.set(null);
    this.hudSurvivorGlitch.set(false);
    this.hudTimeReversed.set(false);
    this.hudButtonGlitch.set(null);
    this.stowawayOnBoard = false;
    this.stowawayPiersLeft = 0;
    this.stowawayAmbushTimer = null;
    this.shakeMode.set('none');
    this.statusBanner.set(null);
    this.voiceReaction.set(null);
    this.audio.stopSpeech();
    this.endingType.set(null);
    this.deathReason.set(null);
    this.killerEntityId.set(null);
    this.piersCleared.set(0);
    this.ghostsAvoided.set(0);
    this.actors.set([]);

    this.voyagePlan = this.generateVoyagePlan();
    this.phase.set('playing');
    this.enterPier(START_PIER, true);
    this.startLoop();
  }

  returnToTitle(): void {
    this.clearTimers();
    this.stopLoop();
    this.audio.setDangerProximity(0);
    this.audio.stopAmbience();
    this.audio.stopSpeech();
    this.voiceReaction.set(null);
    this.isDeparting.set(false);
    this.isTransitioningPier.set(false);
    this.transitionStage.set('idle');
    this.isLiftingGangplank.set(false);
    this.lanternDoubleBlackout.set(false);
    this.vhsStaticActive.set(false);
    this.monkDimActive.set(false);
    this.rowingHallucination.set(null);
    this.panicLevel.set(0);
    this.ghostProximity.set(0);
    this.fakeBlackoutActive.set(false);
    this.stowawayBlackout.set(false);
    this.hudPierGlitch.set(null);
    this.hudSurvivorGlitch.set(false);
    this.hudTimeReversed.set(false);
    this.hudButtonGlitch.set(null);
    this.stowawayOnBoard = false;
    this.stowawayPiersLeft = 0;
    this.stowawayAmbushTimer = null;
    this.shakeMode.set('none');
    this.actors.set([]);
    this.statusBanner.set(null);
    this.phase.set('title');
  }

  triggerRaiseGangplank(): void {
    if (
      this.phase() !== 'playing' ||
      this.isDeparting() ||
      this.isTransitioningPier() ||
      this.transitionStage() !== 'idle' ||
      this.isLiftingGangplank()
    ) {
      return;
    }

    this.soloDepartTimer = null;
    this.isLiftingGangplank.set(true);
    this.liftProgress.set(0);
    this.shakeMode.set('light');
    this.audio.playRopeUntie(this.liftDelayMs());

    // Panicked spoken urgency if a revealed ghost is actively approaching!
    const urgentGhost = this.actors().some(
      (a) => a.category === 'ghost' && a.revealed && !a.boarded && a.progress >= 0.32,
    );
    if (urgentGhost) {
      this.triggerVoiceReaction([{ clip: 'voice_lunge_2', text: 'เร็วสิวะ! แกะเชือก!' }], 'panic');
    }
  }

  private generateVoyagePlan(): PierPlan[] {
    const plan: PierPlan[] = [];

    // Pier 20: Guaranteed normal survivor first so player learns the rhythm
    plan.push({
      pierNumber: 20,
      kind: 'solo_survivor',
      actors: [{ entityId: 'survivor', role: 'solo' }],
    });

    const slots: Array<{ kind: PierPlan['kind']; actors: PierActorPlan[] }> = [
      // 7 solo real survivors (keeps ~10–11 total rescue chances across 20 piers)
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor_elder', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor_injured', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor_child', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor_elder', role: 'solo' }] },
      { kind: 'solo_survivor', actors: [{ entityId: 'survivor_injured', role: 'solo' }] },

      // 3 Disguised Mimics (wide random Mid-Pier / Late Transformation: 25%–78%!)
      {
        kind: 'disguised_mimic',
        actors: [{ entityId: 'ghost_spiral', role: 'solo', disguisedAs: 'survivor' }],
      },
      {
        kind: 'disguised_mimic',
        actors: [{ entityId: 'ghost_hunchback', role: 'solo', disguisedAs: 'survivor_elder' }],
      },
      {
        kind: 'disguised_mimic',
        actors: [
          {
            entityId: Math.random() < 0.5 ? 'ghost_headless' : 'ghost_mask',
            role: 'solo',
            disguisedAs: Math.random() < 0.5 ? 'survivor_injured' : 'survivor_child',
          },
        ],
      },

      // 2 Double Bait encounters
      {
        kind: 'double_bait',
        actors: [
          { entityId: 'survivor', role: 'lead', startDelaySec: 0 },
          { entityId: 'ghost_headless', role: 'chaser', startDelaySec: 2.1, disguisedAs: 'survivor' },
        ],
      },
      {
        kind: 'double_bait',
        actors: [
          { entityId: 'survivor', role: 'lead', startDelaySec: 0 },
          { entityId: 'ghost_mask', role: 'chaser', startDelaySec: 2.1, disguisedAs: 'survivor' },
        ],
      },

      // 1 Ultra-Sneaky Stowaway Mimic (if let aboard -> delayed ambush 1-2 piers later!)
      {
        kind: 'stowaway_mimic',
        actors: [{ entityId: 'ghost_mask', role: 'solo', disguisedAs: 'survivor' }],
      },

      // 2 Rule Breaker Piers ("อย่าเพิ่งแกะเชือก..." — 50% real survivor in mist, 50% trap!)
      {
        kind: 'rule_breaker',
        actors:
          Math.random() < 0.5
            ? [{ entityId: 'survivor_injured', role: 'solo', startDelaySec: 2.3 }]
            : [{ entityId: 'ghost_jhorror', role: 'solo', startDelaySec: 2.1 }],
      },
      {
        kind: 'rule_breaker',
        actors:
          Math.random() < 0.5
            ? [{ entityId: 'survivor_child', role: 'solo', startDelaySec: 2.4 }]
            : [{ entityId: 'ghost_mask', role: 'solo', startDelaySec: 2.1, disguisedAs: 'survivor' }],
      },

      // 1 Runner Chase encounter
      {
        kind: 'runner_chase',
        actors: [
          { entityId: Math.random() < 0.5 ? 'survivor' : 'survivor_child', role: 'lead', startDelaySec: 0 },
          { entityId: 'ghost_runner_chase', role: 'chaser', startDelaySec: 0.85 },
        ],
      },

      // Overt & new horror ghosts
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_lantern', role: 'solo' }] },
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_twins', role: 'solo' }] },
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_monk', role: 'solo' }] },
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_sadeko', role: 'solo' }] },
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_jhorror', role: 'solo' }] },
      { kind: 'solo_ghost', actors: [{ entityId: 'ghost_blink', role: 'solo' }] },
      {
        kind: 'solo_ghost',
        actors: [
          {
            entityId: Math.random() < 0.5 ? 'ghost_crawler_hand' : 'ghost_drowned',
            role: 'solo',
            side: Math.random() < 0.5 ? 'left' : 'right',
          },
        ],
      },
    ];

    const shuffledSlots = this.shuffle(slots).slice(0, 17);

    // Insert 2 Empty Pier traps spaced apart (never consecutive)
    const emptyIdx1 = 2 + Math.floor(Math.random() * 5);
    const emptyIdx2 = 10 + Math.floor(Math.random() * 5);
    shuffledSlots.splice(emptyIdx1, 0, { kind: 'empty_pier', actors: [] });
    shuffledSlots.splice(emptyIdx2, 0, { kind: 'empty_pier', actors: [] });

    for (let i = 0; i < shuffledSlots.length; i++) {
      const pierNum = 19 - i;
      if (pierNum < FINAL_PIER) break;
      plan.push({
        pierNumber: pierNum,
        kind: shuffledSlots[i].kind,
        actors: shuffledSlots[i].actors,
      });
    }

    return plan;
  }

  private enterPier(pierNum: number, playBell: boolean): void {
    const plan = this.voyagePlan.find((p) => p.pierNumber === pierNum) ?? {
      pierNumber: pierNum,
      kind: 'solo_survivor' as const,
      actors: [{ entityId: 'survivor' as const, role: 'solo' as const }],
    };

    this.pierNumber.set(pierNum);
    this.currentPierKind = plan.kind;
    this.isLiftingGangplank.set(false);
    this.liftProgress.set(0);
    this.soloDepartTimer = null;
    this.fogSurgeActive.set(false);
    this.lanternFlicker.set(false);
    this.lanternDoubleBlackout.set(false);
    this.vhsStaticActive.set(false);
    this.monkDimActive.set(false);
    this.rowingHallucination.set(null);
    this.fogRemaining = 0;
    this.flickerRemaining = 0;
    this.blackoutRemaining = 0;
    this.vhsRemaining = 0;
    this.vhsCooldown = 1.0;
    this.monkChantPlayed = false;
    this.fakeBlackoutUsedThisPier = false;
    this.fakeBlackoutActive.set(false);
    this.stowawayBlackout.set(false);
    this.ghostProximity.set(0);
    this.fogCooldown = 4.2 + Math.random() * 2.2;
    this.footstepTimer = 0.45;
    this.shakeMode.set('none');
    this.audio.setDangerProximity(0);

    // Smooth fade pulse on wooden pier sign when arriving at new pier
    this.pierSignFading.set(true);
    if (this.pierSignTimeout) clearTimeout(this.pierSignTimeout);
    this.pierSignTimeout = setTimeout(() => {
      this.pierSignFading.set(false);
    }, 320);

    // Stowaway delayed ambush countdown (1-2 piers after letting a stowaway aboard!)
    if (this.stowawayOnBoard) {
      this.stowawayPiersLeft--;
      if (this.stowawayPiersLeft <= 0) {
        this.stowawayAmbushTimer = 2.6 + Math.random() * 1.2;
      }
    }

    // Rule Breaker Pier cue ("ช่วยด้วย! อย่าเพิ่งแกะเชือก...")
    if (plan.kind === 'rule_breaker') {
      this.audio.playDistantCry();
      this.showBanner('เสียงจากในหมอก: "ช่วยด้วย! อย่าเพิ่งแกะเชือก..."', 'info');
    }

    if (plan.kind === 'empty_pier') {
      this.emptyPierTimer.set(EMPTY_PIER_LIMIT_SEC);
      this.actors.set([]);
    } else {
      this.emptyPierTimer.set(null);
      const spawned = plan.actors.map((a) => this.createActor(a, plan.kind));
      this.actors.set(spawned);
    }

    if (playBell) {
      this.audio.playDockBell();
    }
  }

  private createActor(plan: PierActorPlan, kind: PierPlan['kind']): ActiveActor {
    const def = ENTITY_MAP[plan.entityId];
    const isDisguisedMimic = !!plan.disguisedAs || !!def.disguisedAssetPath;
    const disguisedId =
      plan.disguisedAs ??
      (plan.entityId === 'ghost_hunchback'
        ? 'survivor_elder'
        : def.disguisedAssetPath
          ? 'survivor'
          : undefined);
    const disguiseDef = disguisedId ? ENTITY_MAP[disguisedId] : undefined;

    // Unpredictable delayed spawn (false calm!) on select solo ghosts/mimics
    const allowDelayedSpawn =
      kind === 'solo_ghost' || (kind === 'disguised_mimic' && Math.random() < 0.5);
    const randomDelay =
      allowDelayedSpawn && plan.entityId !== 'ghost_blink' && Math.random() < 0.55
        ? 1.8 + Math.random() * 2.0
        : 0;

    const startDelaySec =
      plan.startDelaySec ??
      (plan.entityId === 'ghost_crawler_hand'
        ? 1.25 + Math.random() * 1.1
        : plan.entityId === 'ghost_drowned'
          ? 1.15 + Math.random() * 1.2
          : randomDelay);

    let speed = 0.145;
    let motionStyle: MotionStyle = 'walk';
    let side: ActiveActor['side'] = 'center';
    let horizontalOffsetPct = 0;
    let initialProgress = 0.0;

    // If disguised, inherit the disguise's normal walking speed & motion style initially
    const activeStyleId = disguisedId ?? plan.entityId;
    switch (activeStyleId) {
      case 'survivor':
        speed = kind === 'runner_chase' ? 0.205 : kind === 'double_bait' ? 0.16 : 0.145;
        motionStyle = kind === 'runner_chase' ? 'run' : 'walk';
        break;
      case 'survivor_elder':
        speed = 0.105;
        motionStyle = 'slow';
        break;
      case 'survivor_injured':
        speed = 0.125;
        motionStyle = 'limp';
        break;
      case 'survivor_child':
        speed = kind === 'runner_chase' ? 0.21 : 0.14;
        motionStyle = kind === 'runner_chase' ? 'run' : 'walk';
        break;
      case 'ghost_runner_chase':
        speed = 0.215;
        motionStyle = 'run';
        horizontalOffsetPct = 4;
        break;
      case 'ghost_crawler_hand':
        speed = 0.16;
        motionStyle = 'crawl';
        side = plan.side ?? 'left';
        initialProgress = 0.16;
        break;
      case 'ghost_lantern':
        speed = 0.14;
        motionStyle = 'walk';
        break;
      case 'ghost_blink':
        speed = 0;
        motionStyle = 'still';
        initialProgress = 0.08;
        break;
      case 'ghost_drowned':
        speed = 0.15;
        motionStyle = 'rise';
        side = plan.side ?? 'right';
        initialProgress = 0.14;
        break;
      case 'ghost_twins':
        speed = 0.14;
        motionStyle = 'walk';
        break;
      case 'ghost_monk':
        speed = 0.118;
        motionStyle = 'slow';
        break;
      case 'ghost_sadeko':
        speed = 0.142;
        motionStyle = 'crawl';
        initialProgress = 0.22;
        break;
      case 'ghost_jhorror':
        speed = 0.165;
        motionStyle = 'walk';
        break;
    }

    const cues: SubtleCueType[] = ['short_shadow', 'micro_twitch', 'lantern_flutter'];
    const isStowaway = kind === 'stowaway_mimic';
    const subtleCueType: SubtleCueType | undefined = isStowaway
      ? 'short_shadow'
      : isDisguisedMimic
        ? cues[Math.floor(Math.random() * cues.length)]
        : undefined;

    // Wide unpredictable reveal window: 25% (far) -> 78% (uncomfortably close!)
    const triggerProgress = 0.25 + Math.random() * 0.53;
    const postTransformSpeedMult = 1.5 + Math.random() * 0.3; // 1.5x - 1.8x

    // Psychological tension: 35% of real survivors also briefly flinch / flutter the lantern!
    const isRedHerringFlinch = def.category === 'survivor' && Math.random() < 0.35;

    // Randomize overt ghost lunge threshold (42% - 72%)
    const lungeThreshold =
      plan.entityId === 'ghost_crawler_hand' || plan.entityId === 'ghost_drowned'
        ? 0.52 + Math.random() * 0.16
        : 0.42 + Math.random() * 0.3;

    return {
      uid: `actor_${this.uidCounter++}`,
      entityId: plan.entityId,
      category: def.category,
      role: plan.role,
      progress: initialProgress,
      visible: startDelaySec <= 0,
      startDelaySec,
      elapsedSec: 0,
      currentSheetPath: disguiseDef ? disguiseDef.sheetPath : def.sheetPath,
      currentFrameDurationSec: disguiseDef ? disguiseDef.frameDurationSec : def.frameDurationSec,
      currentFrameAspectRatio: disguiseDef ? disguiseDef.frameAspectRatio : def.frameAspectRatio,
      revealed: !isDisguisedMimic,
      boarded: false,
      side,
      horizontalOffsetPct,
      speed,
      stretchY: 1,
      glitching: false,
      motionStyle,
      blinkTimer: 1.55,
      blinkPhase: 'idle',
      blinkFrameIndex: 0,
      isWideSprite: !!def.isWideSprite,
      baseHeightRatio: disguiseDef ? (disguiseDef.baseHeightRatio ?? 1.0) : (def.baseHeightRatio ?? 1.0),
      isDisguisedMimic,
      disguisedAs: disguisedId,
      transformTriggerProgress: triggerProgress,
      transformState: 'none',
      transformTimer: 0,
      subtleCueType,
      subtleCueActive: false,
      postTransformSpeedMult,
      lungeState: 'none',
      lungeTimer: 0,
      lungeElapsed: 0,
      lungeTargetDuration: 1.8,
      gridRows: disguiseDef ? (disguiseDef.gridRows ?? 1) : (def.gridRows ?? 1),
      customFrameCol:
        plan.entityId === 'ghost_monk' ||
        plan.entityId === 'ghost_jhorror' ||
        plan.entityId === 'ghost_sadeko'
          ? 0
          : undefined,
      customFrameRow:
        plan.entityId === 'ghost_monk' || plan.entityId === 'ghost_jhorror'
          ? 1
          : plan.entityId === 'ghost_sadeko'
            ? 0
            : undefined,
      stopGoTimer: 0.85,
      stopGoPaused: false,
      lungeThreshold,
      fogSkipDone: false,
      fogSkipTimer: 0,
      isRedHerringFlinch,
      isStowaway,
    };
  }

  private startLoop(): void {
    this.stopLoop();
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(Math.max((now - this.lastFrameTime) / 1000, 0), 0.05);
      this.lastFrameTime = now;
      this.update(dt);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private update(dt: number): void {
    // Continuously advance smooth 8-frame rowing phase (0.0 -> 7.0 over 3.2s) for /assets/switch2.jpeg
    if (this.phase() === 'playing' && this.transitionStage() === 'rowing') {
      this.rowingPhase.set(Math.min(7, this.rowingPhase() + dt * (7 / 3.15)));
      return;
    }

    if (
      this.phase() !== 'playing' ||
      this.isDeparting() ||
      this.isTransitioningPier() ||
      this.transitionStage() !== 'idle'
    ) {
      return;
    }

    // Gentle natural decay of panic over time
    if (this.panicLevel() > 0) {
      this.panicLevel.set(Math.max(0, this.panicLevel() - dt * 0.028));
    }

    if (this.vhsRemaining > 0) {
      this.vhsRemaining -= dt;
      if (this.vhsRemaining <= 0) {
        this.vhsRemaining = 0;
        this.vhsStaticActive.set(false);
      }
    }

    // 1. Dawn countdown (briefly ticks backwards during 4th-wall HUD glitch!)
    const nextDawn = this.hudTimeReversed()
      ? Math.min(VOYAGE_TIME_LIMIT_SEC, this.dawnTimeRemaining() + dt * 2.2)
      : Math.max(0, this.dawnTimeRemaining() - dt);
    this.dawnTimeRemaining.set(nextDawn);
    if (nextDawn <= 0) {
      this.triggerJumpScare('dawn_timeout', null);
      return;
    }

    // 1B. Stowaway Imposter delayed ambush check!
    if (this.stowawayAmbushTimer !== null && !this.stowawayBlackout()) {
      this.stowawayAmbushTimer -= dt;
      if (this.stowawayAmbushTimer <= 0) {
        this.stowawayAmbushTimer = null;
        this.stowawayOnBoard = false;
        this.stowawayBlackout.set(true);
        this.audio.playBreathingBehind();
        this.triggerVoiceReaction([{ clip: 'voice_behind', text: 'ใครอยู่ข้างหลังวะ...' }], 'dread', true);
        this.showBanner('มีบางอย่างหายใจอยู่ข้างหลังคุณ...', 'danger');
        this.stowawayAmbushTimeout = setTimeout(() => {
          if (this.phase() === 'playing') {
            this.triggerJumpScare('stowaway_attack', 'ghost_mask');
          }
        }, 1250);
        return;
      }
    }

    // 2. Auto-depart beat after solo survivor safely boarded
    if (this.soloDepartTimer !== null) {
      this.soloDepartTimer -= dt;
      if (this.soloDepartTimer <= 0) {
        this.soloDepartTimer = null;
        this.departPierSafely();
        return;
      }
    }

    // 3. Fog surge, lantern flicker, & double blackout timers
    if (this.fogRemaining > 0) {
      this.fogRemaining -= dt;
      if (this.fogRemaining <= 0) {
        this.fogRemaining = 0;
        this.fogSurgeActive.set(false);
      }
    } else {
      this.fogCooldown -= dt;
      if (this.fogCooldown <= 0 && !this.hasBlinkGhost()) {
        this.fogRemaining = 1.55 + Math.random() * 0.45;
        this.fogSurgeActive.set(true);
        this.fogCooldown = 5.0 + Math.random() * 2.5;
      }
    }

    if (this.flickerRemaining > 0) {
      this.flickerRemaining -= dt;
      if (this.flickerRemaining <= 0) {
        this.flickerRemaining = 0;
        this.lanternFlicker.set(false);
      }
    }

    if (this.blackoutRemaining > 0) {
      this.blackoutRemaining -= dt;
      if (this.blackoutRemaining <= 0) {
        this.blackoutRemaining = 0;
        this.lanternDoubleBlackout.set(false);
      }
    }

    // Random stereo-panned Thai ghost whispers during quiet tension
    this.whisperCooldown -= dt;
    if (this.whisperCooldown <= 0 && this.pierNumber() < 20) {
      if (Math.random() < 0.72) {
        this.audio.playGhostWhisperClip();
      } else {
        this.audio.playStereoWhisper();
      }
      this.whisperCooldown = 8 + Math.random() * 10;
    }

    // Random 0.10s Subliminal pale ghost face flash in the mist (non-lethal psychological dread)
    this.subliminalCooldown -= dt;
    if (
      this.subliminalCooldown <= 0 &&
      this.pierNumber() < 20 &&
      !this.isDeparting() &&
      !this.isTransitioningPier()
    ) {
      this.subliminalCooldown = 9 + Math.random() * 11;
      if (this.lanternFlicker() || this.fogSurgeActive() || this.ghostProximity() > 0.25) {
        this.subliminalFlash.set(true);
        this.audio.playVhsStaticBlip();
        if (this.subliminalTimeout) clearTimeout(this.subliminalTimeout);
        this.subliminalTimeout = setTimeout(() => {
          this.subliminalFlash.set(false);
        }, 110);
      }
    }

    // Random non-lethal micro-scare edge flash during gameplay
    this.microScareCooldown -= dt;
    if (this.microScareCooldown <= 0 && this.pierNumber() < 19 && !this.isLiftingGangplank()) {
      const pool = ['assets/ghost_mask.png', 'assets/ghost_headless.png', 'assets/ghost_drowned.png'];
      const side: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
      this.microScare.set({
        sprite: pool[Math.floor(Math.random() * pool.length)],
        side,
      });
      this.flickerRemaining = 0.18;
      this.lanternFlicker.set(true);
      this.audio.playVhsStaticBlip();
      if (this.microScareTimeout) clearTimeout(this.microScareTimeout);
      this.microScareTimeout = setTimeout(() => {
        this.microScare.set(null);
    this.subliminalFlash.set(false);
      }, 160);
      this.microScareCooldown = 14 + Math.random() * 14;
    }

    // 4th Wall HUD Horror Glitches (when PIER <= 10 OR panicLevel > 0.70)
    if (this.pierNumber() <= 10 || this.panicLevel() > 0.7) {
      this.hudGlitchCooldown -= dt;
      if (this.hudGlitchCooldown <= 0) {
        const roll = Math.random();
        if (roll < 0.36) {
          const modes: Array<'00' | '??' | 'upside_down'> = ['00', '??', 'upside_down'];
          this.hudPierGlitch.set(modes[Math.floor(Math.random() * modes.length)]);
        } else if (roll < 0.68) {
          this.hudTimeReversed.set(true);
        } else {
          this.hudButtonGlitch.set(Math.random() < 0.5 ? 'อย่าปล่อยมันขึ้นมา' : 'มองข้างหลัง');
        }
        this.audio.playVhsStaticBlip();
        if (this.hudGlitchTimeout) clearTimeout(this.hudGlitchTimeout);
        this.hudGlitchTimeout = setTimeout(() => {
          this.hudPierGlitch.set(null);
          this.hudTimeReversed.set(false);
          this.hudButtonGlitch.set(null);
        }, 850);
        this.hudGlitchCooldown = 5.5 + Math.random() * 6.0;
      }
    }

    // 4. Empty pier countdown trap
    const emptyTimer = this.emptyPierTimer();
    if (emptyTimer !== null && !this.isLiftingGangplank()) {
      const updated = Math.max(0, emptyTimer - dt);
      this.emptyPierTimer.set(updated);
      const danger = updated <= 5 ? (5 - updated) / 5 : 0.1;
      this.audio.setDangerProximity(danger * 0.72);
      if (updated <= 0) {
        this.triggerJumpScare('empty_pier_timeout', 'ghost_drowned');
        return;
      }
    }

    // 5. Update actors
    let maxGhostDanger = emptyTimer !== null && emptyTimer <= 5 ? (5 - emptyTimer) / 7 : 0;
    let maxWalkerProgress = 0;
    let hasFastWalker = false;
    let needsLanternFlutter = false;
    let mutated = false;

    const currentActors = this.actors();
    const nextActors = currentActors.map((orig) => {
      if (orig.boarded) return orig;
      const a = { ...orig };
      mutated = true;

      a.elapsedSec += dt;
      if (!a.visible) {
        if (a.elapsedSec >= a.startDelaySec) {
          a.visible = true;
        }
        return a;
      }

      // Red Herring cue on real survivors (makes players hesitate!)
      if (a.category === 'survivor' && a.isRedHerringFlinch && a.progress >= 0.3 && a.progress <= 0.62) {
        needsLanternFlutter = true;
      }

      // Stowaway subtle tell: abnormally short shadow + occasional subtle twitch past 22%
      if (a.isStowaway && a.progress >= 0.22 && !a.subtleCueActive) {
        a.subtleCueActive = true;
      }

      // ---- Mid-Pier / Late Transformation State Machine (skipped for silent Stowaway Mimics!) ----
      if (a.isDisguisedMimic && !a.isStowaway && a.transformState !== 'transformed') {
        // Activate subtle cue once past 22% of pier
        if (a.progress >= 0.22 && !a.subtleCueActive) {
          a.subtleCueActive = true;
        }
        if (a.subtleCueActive && a.subtleCueType === 'lantern_flutter' && a.transformState === 'none') {
          needsLanternFlutter = true;
        }

        // Trigger transformation at wide random progress (25% - 78%)
        if (a.transformState === 'none' && a.progress >= a.transformTriggerProgress) {
          a.transformState = 'pausing';
          a.transformTimer = 0.28 + Math.random() * 0.07; // 0.28–0.35s pause
          this.blackoutRemaining = 0.38;
          this.lanternDoubleBlackout.set(true);
          this.audio.playAcousticDrop(0.28);
          this.audio.playRadioStaticBurst();
          this.triggerBriefShake(340);
          return a;
        }

        if (a.transformState === 'pausing') {
          a.transformTimer -= dt;
          if (a.transformTimer <= 0) {
            // Enter 0.2s distortion & black mist burst + swap sprite sheet immediately!
            const trueDef = ENTITY_MAP[a.entityId];
            a.transformState = 'distorting';
            a.transformTimer = 0.22;
            a.revealed = true;
            a.currentSheetPath = trueDef.sheetPath;
            a.currentFrameAspectRatio = trueDef.frameAspectRatio;
            a.baseHeightRatio = trueDef.baseHeightRatio ?? 1.0;
            // Accelerate speed 1.5x–1.8x and speed up sprite animation duration proportionally
            a.speed = Math.min(0.27, a.speed * a.postTransformSpeedMult);
            a.currentFrameDurationSec = Math.max(
              0.38,
              Number((trueDef.frameDurationSec / a.postTransformSpeedMult).toFixed(2)),
            );
            a.motionStyle = a.entityId === 'ghost_spiral' || a.entityId === 'ghost_hunchback' ? 'walk' : 'run';
            if (a.entityId === 'ghost_spiral') a.glitching = true;
            this.audio.playAnomalySting();
            this.triggerVoiceReaction(
              [
                { clip: 'voice_transform_1', text: 'เฮ้ย! นั่นไม่ใช่คน!' },
                { clip: 'voice_transform_2', text: 'เชี่ย... หน้ามันเปลี่ยน!' },
              ],
              'panic',
              true,
            );
          }
          return a;
        }

        if (a.transformState === 'distorting') {
          a.transformTimer -= dt;
          if (a.transformTimer <= 0) {
            a.transformState = 'transformed';
          }
          // Start lunging forward even at tail end of distortion
          a.progress = Math.min(1.0, a.progress + a.speed * dt * 0.5);
          return a;
        }
      }

      // Occasional Fog-Skip Step (vanishes into mist 0.52s, reappears closer!)
      if (
        a.category === 'ghost' &&
        a.revealed &&
        !a.fogSkipDone &&
        a.lungeState === 'none' &&
        a.entityId !== 'ghost_blink' &&
        a.entityId !== 'ghost_crawler_hand' &&
        a.entityId !== 'ghost_drowned' &&
        a.progress >= 0.28 &&
        a.progress <= 0.44 &&
        Math.random() < dt * 0.65
      ) {
        a.fogSkipDone = true;
        a.fogSkipTimer = 0.52;
        this.fogRemaining = 0.65;
        this.fogSurgeActive.set(true);
        return a;
      }

      if (a.fogSkipTimer && a.fogSkipTimer > 0) {
        a.fogSkipTimer -= dt;
        if (a.fogSkipTimer <= 0) {
          a.fogSkipTimer = 0;
          a.progress = Math.min(0.72, a.progress + 0.16);
          this.flickerRemaining = 0.18;
          this.lanternFlicker.set(true);
          this.audio.playVhsStaticBlip();
        }
        return a;
      }

      // ---- Terrifying Ghost Lunge (Fair Exponential Ease-In + Per-Ghost Styles) ----
      const canPierLunge =
        a.category === 'ghost' &&
        a.revealed &&
        a.entityId !== 'ghost_blink' &&
        a.entityId !== 'ghost_runner_chase' &&
        a.transformState !== 'pausing' &&
        a.transformState !== 'distorting';

      const lungeThreshold =
        a.lungeThreshold ??
        (a.entityId === 'ghost_crawler_hand' || a.entityId === 'ghost_drowned' ? 0.58 : 0.52);

      if (canPierLunge && a.lungeState === 'none' && a.progress >= lungeThreshold) {
        a.lungeState = 'telegraph';
        a.lungeTimer = 0.15; // Brief terrifying 0.15s freeze before lunging
        this.blackoutRemaining = 0.24;
        this.lanternDoubleBlackout.set(true);
        this.audio.playLungeShriek();
        this.triggerBriefShake(240);

        // Fake Blackout (0.4s pitch-black freeze + close wood creak + ghost jumps closer!)
        if (!this.fakeBlackoutUsedThisPier && (this.pierNumber() <= 10 || Math.random() < 0.35)) {
          this.fakeBlackoutUsedThisPier = true;
          this.fakeBlackoutActive.set(true);
          this.audio.playCloseWoodCreak();
          this.triggerVoiceReaction([{ clip: 'voice_blackout', text: 'ไฟดับทำไมวะ! มองไม่เห็น!' }], 'panic', true);
          a.progress = Math.min(0.76, a.progress + 0.12);
          if (this.fakeBlackoutTimeout) clearTimeout(this.fakeBlackoutTimeout);
          this.fakeBlackoutTimeout = setTimeout(() => {
            this.fakeBlackoutActive.set(false);
          }, 400);
        } else {
          this.triggerVoiceReaction(
            [
              { clip: 'voice_lunge_1', text: 'เหี้ย! มันพุ่งมาแล้ว!' },
              { clip: 'voice_lunge_2', text: 'เร็วสิวะ! แกะเชือก!' },
            ],
            'panic',
            true,
          );
        }

        if (this.currentPierKind === 'rule_breaker') {
          this.audio.playGhostWhisperClip('ghost_whisper_3');
          this.showBanner('อ ย่ า เ พิ่ ง แ ก ะ เ ชื อ ก . . .', 'danger');
        }
        return a;
      }

      if (a.lungeState === 'telegraph') {
        a.lungeTimer -= dt;
        if (a.lungeTimer <= 0) {
          a.lungeState = 'lunging';
          a.lungeElapsed = 0;
          // Fair escape window: always slightly longer than current boat rope-untie delay
          const liftSec = this.liftDelayMs() / 1000;
          a.lungeTargetDuration = liftSec + 0.42;
          // Fast frame-chop during lunge (0.26s - 0.32s)
          a.currentFrameDurationSec = a.entityId === 'ghost_crawler_hand' || a.entityId === 'ghost_drowned' ? 0.32 : 0.26;
          a.motionStyle = 'run';
          a.glitching = true;
        }
        return a;
      }

      if (a.lungeState === 'lunging') {
        // Exponential ease-in velocity (starts ~1.1x and ramps up to ~3.4x near the boat!)
        a.lungeElapsed += dt;
        const t = Math.min(1, a.lungeElapsed / a.lungeTargetDuration);
        const remaining = 1.0 - lungeThreshold;
        const expCurve = Math.pow(t, 2.05);
        a.progress = Math.min(1.0, lungeThreshold + remaining * expCurve);

        // Increase panic while a ghost is lunging
        this.panicLevel.set(Math.min(1, this.panicLevel() + dt * 0.22));

        // Lock special 4x2 ghosts to their terrifying lunge frames!
        if (a.entityId === 'ghost_monk') {
          a.customFrameRow = 1;
          a.customFrameCol = 2; // Screaming lunge
        } else if (a.entityId === 'ghost_jhorror') {
          a.customFrameRow = 1;
          a.customFrameCol = 1; // Outstretched clawed lunge
        } else if (a.entityId === 'ghost_sadeko') {
          const frameIdx = Math.min(7, Math.floor(a.progress * 8));
          a.customFrameRow = Math.floor(frameIdx / 4);
          a.customFrameCol = frameIdx % 4;
          this.vhsStaticActive.set(true);
          this.vhsRemaining = 0.25;
        }

        if (a.entityId === 'ghost_hunchback' && a.stretchY < 1.38) {
          a.stretchY = Math.min(1.38, a.stretchY + dt * 0.55);
        }

        if (a.side === 'center' && a.progress > maxWalkerProgress) {
          maxWalkerProgress = a.progress;
          hasFastWalker = true;
        }
        if (a.progress > maxGhostDanger) maxGhostDanger = a.progress;
        return a;
      }

      // ---- Special 3 New Ghost Behaviors (Pre-Lunge) ----
      if (a.entityId === 'ghost_monk') {
        a.progress = Math.min(1.0, a.progress + a.speed * dt);
        a.customFrameRow = 1;
        a.customFrameCol = a.progress >= 0.34 ? 1 : 0; // Calm beads -> reaching hand
        if (a.progress >= 0.44 && !this.monkChantPlayed) {
          this.monkChantPlayed = true;
          this.monkDimActive.set(true);
          this.audio.playMonkChantDrone();
        }
      } else if (a.entityId === 'ghost_sadeko') {
        a.progress = Math.min(1.0, a.progress + a.speed * dt);
        const frameIdx = Math.min(7, Math.floor(a.progress * 8));
        a.customFrameRow = Math.floor(frameIdx / 4);
        a.customFrameCol = frameIdx % 4;
        this.vhsCooldown -= dt;
        if (this.vhsCooldown <= 0) {
          this.vhsStaticActive.set(true);
          this.vhsRemaining = 0.24;
          this.vhsCooldown = 1.05 + Math.random() * 0.65;
          this.audio.playVhsStaticBlip();
        }
      } else if (a.entityId === 'ghost_jhorror') {
        a.stopGoTimer = (a.stopGoTimer ?? 0.85) - dt;
        if (a.stopGoTimer <= 0) {
          a.stopGoPaused = !a.stopGoPaused;
          a.stopGoTimer = a.stopGoPaused ? 0.38 + Math.random() * 0.2 : 0.72 + Math.random() * 0.35;
        }
        a.customFrameRow = 1;
        a.customFrameCol = a.stopGoPaused ? 2 : 0; // Twisted-neck freeze vs eerie walk
        if (!a.stopGoPaused) {
          a.progress = Math.min(1.0, a.progress + a.speed * dt);
        }
      } else if (a.entityId === 'ghost_blink') {
        a.blinkTimer -= dt;
        if (a.blinkPhase === 'idle' && a.blinkTimer <= 0) {
          const useFog = Math.random() < 0.5;
          if (useFog) {
            this.fogRemaining = 1.35;
            this.fogSurgeActive.set(true);
          } else {
            this.flickerRemaining = 0.4;
            this.lanternFlicker.set(true);
          }
          a.blinkPhase = 'obscured';
          a.blinkTimer = useFog ? 0.4 : 0.18;
        } else if (a.blinkPhase === 'obscured' && a.blinkTimer <= 0) {
          // Final Close-Up Warp when close
          if (a.progress >= 0.68 && a.progress < 0.85) {
            a.progress = 0.86;
            a.blinkFrameIndex = (a.blinkFrameIndex + 1) % 4;
            this.blackoutRemaining = 0.28;
            this.lanternDoubleBlackout.set(true);
            this.audio.playLungeShriek();
            this.triggerBriefShake(280);
            a.blinkPhase = 'idle';
            a.blinkTimer = this.liftDelayMs() / 1000 + 0.35;
          } else {
            a.progress = Math.min(1.0, a.progress + 0.24);
            a.blinkFrameIndex = (a.blinkFrameIndex + 1) % 4;
            this.audio.playAnomalySting();
            this.triggerBriefShake(220);
            a.blinkPhase = 'idle';
            a.blinkTimer = 1.6 + Math.random() * 0.4;
          }
        }
      } else {
        a.progress = Math.min(1.0, a.progress + a.speed * dt);
      }

      if (a.revealed && a.entityId === 'ghost_hunchback' && a.stretchY < 1.36) {
        a.stretchY = Math.min(1.36, a.stretchY + dt * 0.42);
      }

      if (
        a.side === 'center' &&
        a.entityId !== 'ghost_blink' &&
        a.entityId !== 'ghost_drowned' &&
        a.progress > maxWalkerProgress
      ) {
        maxWalkerProgress = a.progress;
        if (a.motionStyle === 'run' || a.transformState === 'transformed') {
          hasFastWalker = true;
        }
      }

      // SILENCE RULE: Do NOT spoil disguised mimics with danger drone before visual reveal!
      if (a.category === 'ghost' && a.revealed) {
        const threat = a.progress;
        if (threat > maxGhostDanger) maxGhostDanger = threat;
      }

      return a;
    });

    // Subtle lantern flutter cue for disguised mimics before transform
    if (needsLanternFlutter && this.blackoutRemaining <= 0) {
      this.flutterCooldown -= dt;
      if (this.flutterCooldown <= 0) {
        this.flickerRemaining = 0.12;
        this.lanternFlicker.set(true);
        this.flutterCooldown = 0.9 + Math.random() * 0.7;
      }
    }

    if (mutated) {
      this.actors.set(nextActors);
    }

    // Wooden pier footsteps
    if (maxWalkerProgress > 0.05) {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.audio.playWoodFootstep(0.25 + maxWalkerProgress * 0.75);
        this.footstepTimer = hasFastWalker ? 0.23 : 0.48;
      }
    }

    // Feed live ghost proximity to brass lantern glow & combined stress to audio drone
    this.ghostProximity.set(maxGhostDanger);
    const combinedStress = Math.max(maxGhostDanger, this.panicLevel() * 0.78);
    this.audio.setDangerProximity(combinedStress);

    // 6. Arrival checks at boat bow (progress >= 1.0)
    let triggeredKill: { reason: DeathReason; entityId: EntityId } | null = null;
    for (const a of nextActors) {
      if (!a.visible || a.boarded || a.progress < 1.0) continue;

      if (a.category === 'ghost') {
        // PEAK TWIST: Ultra-sneaky Stowaway boards silently without immediate jumpscare!
        if (a.isStowaway && !this.isLiftingGangplank()) {
          a.boarded = true;
          this.stowawayOnBoard = true;
          this.stowawayPiersLeft = Math.random() < 0.5 ? 1 : 2;
          // Quietly flicker survivor counter to ??/10 and subtly drain 1 if any saved
          this.hudSurvivorGlitch.set(true);
          if (this.survivorsSaved() > 0) {
            this.survivorsSaved.update((n) => Math.max(0, n - 1));
          }
          this.audio.playSurvivorBoarded();
          this.audio.playVhsStaticBlip();
          setTimeout(() => this.hudSurvivorGlitch.set(false), 1800);
          if (this.soloDepartTimer === null) {
            this.soloDepartTimer = 0.9;
          }
          continue;
        }

        triggeredKill = {
          reason: this.isLiftingGangplank() ? 'lift_too_late' : 'ghost_boarded',
          entityId: a.entityId,
        };
        break;
      }

      if (!this.isLiftingGangplank()) {
        a.boarded = true;
        const saved = Math.min(MAX_SURVIVORS, this.survivorsSaved() + 1);
        this.survivorsSaved.set(saved);
        // Rescuing a real human eases panic!
        this.panicLevel.set(Math.max(0, this.panicLevel() - 0.32));
        this.audio.playSurvivorBoarded();

        const hasThreatBehind = nextActors.some(
          (other) => other.uid !== a.uid && other.category === 'ghost' && !other.boarded,
        );

        if (saved >= MAX_SURVIVORS && !hasThreatBehind) {
          this.showBanner('รับผู้รอดชีวิตครบ 10 คนแล้ว!', 'safe');
          this.actors.set([...nextActors]);
          this.finishEnding('all_saved');
          return;
        }

        if (hasThreatBehind) {
          this.showBanner(
            this.currentPierKind === 'runner_chase'
              ? 'ผู้รอดชีวิตขึ้นเรือแล้ว! รีบแกะเชือก!'
              : 'ขึ้นเรือแล้ว! ระวังคนข้างหลัง!',
            'danger',
          );
        } else {
          this.showBanner(`ผู้รอดชีวิตขึ้นเรือแล้ว (+1) — ${saved}/${MAX_SURVIVORS}`, 'safe');
          if (this.soloDepartTimer === null) {
            this.soloDepartTimer = 0.8;
          }
        }
      }
    }

    if (triggeredKill) {
      this.triggerJumpScare(triggeredKill.reason, triggeredKill.entityId);
      return;
    }

    if (mutated) {
      this.actors.set([...nextActors]);
    }

    // 7. Unmooring / untying rope progress
    if (this.isLiftingGangplank()) {
      const liftSec = this.liftDelayMs() / 1000;
      const nextLift = Math.min(1, this.liftProgress() + dt / liftSec);
      this.liftProgress.set(nextLift);

      if (nextLift >= 1) {
        this.isLiftingGangplank.set(false);
        this.shakeMode.set('none');

        const hadGhost = nextActors.some((a) => a.category === 'ghost' && !a.boarded);
        const closeCall = nextActors.some(
          (a) => a.category === 'ghost' && !a.boarded && a.progress >= 0.56,
        );

        if (closeCall) {
          this.panicLevel.set(Math.min(1, this.panicLevel() + 0.3));
          this.audio.playCloseCallSnap();
          this.triggerVoiceReaction(
            [
              { clip: 'voice_close_call_1', text: 'เกือบไปแล้วกู!' },
              { clip: 'voice_close_call_1', text: 'เกือบไปแล้วกู!' },
              { clip: 'voice_close_call_2', text: 'เกือบไปแล้วกู... ใจจะวาย!' },
              { clip: 'voice_close_call_3', text: 'เหี้ยเอ๊ย! เกือบไม่ทัน!' },
            ],
            'panic',
            true,
          );
          this.showBanner('เฉียดฉิว! ออกเรือทันเวลาพอดี!', 'safe');
        } else {
          this.audio.playGangplankLock();
        }

        if (hadGhost) {
          this.ghostsAvoided.update((n) => n + 1);
        }

        this.departPierSafely();
      }
    }
  }

  private departPierSafely(): void {
    this.audio.setDangerProximity(0);
    this.piersCleared.update((n) => n + 1);

    if (this.survivorsSaved() >= MAX_SURVIVORS) {
      this.finishEnding('all_saved');
      return;
    }

    if (this.pierNumber() <= FINAL_PIER) {
      this.finishEnding('escaped');
      return;
    }

    const nextPier = this.pierNumber() - 1;
    this.transitionTargetPier.set(nextPier);

    // Departing Pier Stalker (~35% chance: non-lethal ghost watches from pier edge as boat leaves!)
    if (Math.random() < 0.35 && this.actors().every((a) => a.category !== 'ghost')) {
      const stalkers = ['assets/ghost_headless.png', 'assets/ghost_mask.png', 'assets/ghost_twins.png'];
      this.departingStalker.set(stalkers[Math.floor(Math.random() * stalkers.length)]);
    } else {
      this.departingStalker.set(null);
    }

    // Seamless Unmooring -> Rowing Cross-Fade (~4.6s total):
    // Phase 1 (0.0s -> 0.65s): Rope slips free, boat begins pulling back while rowing video warms up underneath
    this.isDeparting.set(true);
    this.transitionStage.set('departing');
    this.fogSurgeActive.set(true);
    this.shakeMode.set('light');
    this.audio.playWaterParting();

    if (this.transitionTimeout) clearTimeout(this.transitionTimeout);
    if (this.microScareTimeout) {
      clearTimeout(this.microScareTimeout);
      this.microScareTimeout = null;
    }
    if (this.subliminalTimeout) {
      clearTimeout(this.subliminalTimeout);
      this.subliminalTimeout = null;
    }
    if (this.hudGlitchTimeout) {
      clearTimeout(this.hudGlitchTimeout);
      this.hudGlitchTimeout = null;
    }
    if (this.fakeBlackoutTimeout) {
      clearTimeout(this.fakeBlackoutTimeout);
      this.fakeBlackoutTimeout = null;
    }
    if (this.pierSignTimeout) {
      clearTimeout(this.pierSignTimeout);
      this.pierSignTimeout = null;
    }
    if (this.stowawayAmbushTimeout) {
      clearTimeout(this.stowawayAmbushTimeout);
      this.stowawayAmbushTimeout = null;
    }
    this.clearRowingAudioTimers();

    this.transitionTimeout = setTimeout(() => {
      if (this.phase() !== 'playing') return;

      // Phase 2 (0.65s -> 3.85s = 3.2s): Cross-fade smoothly into /assets/switch3.mp4 rowing clip
      this.isTransitioningPier.set(true);
      this.transitionStage.set('rowing');
      this.rowingPhase.set(0);
      this.shakeMode.set('none');

      this.audio.playRowingStroke();
      [980, 1960].forEach((delay) => {
        this.rowingAudioTimers.push(
          setTimeout(() => {
            if (this.phase() === 'playing' && this.transitionStage() === 'rowing') {
              this.audio.playRowingStroke();
            }
          }, delay),
        );
      });

      // Mid-Rowing Hallucination (~32% chance: brief ghost peek in fog + eerie hull knocks)
      if (Math.random() < 0.32) {
        const halluPool = [
          'assets/ghost_drowned.png',
          'assets/ghost_headless.png',
          'assets/ghost_mask.png',
          'assets/ghost_twins.png',
        ];
        const side: 'left' | 'right' = Math.random() < 0.5 ? 'left' : 'right';
        const sprite = halluPool[Math.floor(Math.random() * halluPool.length)];
        this.rowingAudioTimers.push(
          setTimeout(() => {
            if (this.phase() !== 'playing' || this.transitionStage() !== 'rowing') return;
            this.audio.playHullKnock();
            this.audio.playGhostWhisperClip();
            this.rowingHallucination.set({ sprite, side });
            this.triggerVoiceReaction(
              [{ clip: 'voice_hallucination', text: 'อย่ามอง... พายต่อไป...' }],
              'dread',
            );
            this.panicLevel.set(Math.min(1, this.panicLevel() + 0.14));
            this.rowingAudioTimers.push(
              setTimeout(() => {
                this.rowingHallucination.set(null);
              }, 520),
            );
          }, 950 + Math.floor(Math.random() * 900)),
        );
      }

      this.transitionTimeout = setTimeout(() => {
        if (this.phase() !== 'playing') return;

        // Phase 3 (3.65s -> 4.45s): Glide into next pier & dock with soft bump + bell!
        this.isDeparting.set(false);
        this.enterPier(nextPier, true);
        this.transitionStage.set('docking');
        this.fogSurgeActive.set(true);
        this.isTransitioningPier.set(false);
        this.audio.playDockBump();

        this.transitionTimeout = setTimeout(() => {
          if (this.phase() !== 'playing') return;
          this.transitionStage.set('idle');
          this.fogSurgeActive.set(false);
          this.shakeMode.set('none');
          this.lastFrameTime = performance.now();
        }, 800);
      }, 3200);
    }, 450);
  }

  private triggerJumpScare(reason: DeathReason, entityId: EntityId | null): void {
    this.clearTimers();
    this.stopLoop();

    this.killerEntityId.set(entityId);
    this.deathReason.set(reason);
    this.isLiftingGangplank.set(false);
    this.shakeMode.set('heavy');
    this.phase.set('jumpscare');
    this.audio.playJumpScare();
    this.triggerVoiceReaction([{ clip: 'voice_scream', text: 'อ๊ากกก! อย่านะ!' }], 'scream', true);

    this.jumpscareTimeout = setTimeout(() => {
      this.shakeMode.set('none');
      this.endingType.set('killed');
      this.phase.set('ending');
    }, 1350);
  }

  private finishEnding(ending: EndingType): void {
    this.clearTimers();
    this.stopLoop();
    this.audio.setDangerProximity(0);
    this.audio.playEndingSound(ending);
    this.shakeMode.set('none');
    this.isLiftingGangplank.set(false);
    this.isDeparting.set(false);
    this.isTransitioningPier.set(false);
    this.transitionStage.set('idle');
    this.endingType.set(ending);
    this.phase.set('ending');
  }

  private hasBlinkGhost(): boolean {
    return this.actors().some((a) => a.entityId === 'ghost_blink' && a.visible && !a.boarded);
  }

  private triggerBriefShake(durationMs: number): void {
    if (this.isLiftingGangplank()) return;
    this.shakeMode.set('light');
    if (this.revealShakeTimeout) clearTimeout(this.revealShakeTimeout);
    this.revealShakeTimeout = setTimeout(() => {
      if (!this.isLiftingGangplank() && this.phase() === 'playing') {
        this.shakeMode.set('none');
      }
    }, durationMs);
  }

  private triggerVoiceReaction(
    lines: Array<{ clip: VoiceClipId; text: string }>,
    mood: 'panic' | 'dread' | 'scream' = 'panic',
    force = false,
  ): void {
    const picked = lines[Math.floor(Math.random() * lines.length)];
    this.audio.playVoiceClip(picked.clip, mood, force);
    this.voiceReaction.set({ text: picked.text, mood });
    if (this.voiceReactionTimeout) clearTimeout(this.voiceReactionTimeout);
    this.voiceReactionTimeout = setTimeout(() => {
      this.voiceReaction.set(null);
    }, mood === 'scream' ? 1200 : 2700);
  }

  private showBanner(text: string, tone: StatusBanner['tone']): void {
    this.statusBanner.set({ text, tone });
    if (this.bannerTimeout) clearTimeout(this.bannerTimeout);
    this.bannerTimeout = setTimeout(() => {
      this.statusBanner.set(null);
    }, 2400);
  }

  private clearTimers(): void {
    if (this.bannerTimeout) {
      clearTimeout(this.bannerTimeout);
      this.bannerTimeout = null;
    }
    if (this.voiceReactionTimeout) {
      clearTimeout(this.voiceReactionTimeout);
      this.voiceReactionTimeout = null;
    }
    if (this.transitionTimeout) {
      clearTimeout(this.transitionTimeout);
      this.transitionTimeout = null;
    }
    if (this.microScareTimeout) {
      clearTimeout(this.microScareTimeout);
      this.microScareTimeout = null;
    }
    if (this.subliminalTimeout) {
      clearTimeout(this.subliminalTimeout);
      this.subliminalTimeout = null;
    }
    if (this.hudGlitchTimeout) {
      clearTimeout(this.hudGlitchTimeout);
      this.hudGlitchTimeout = null;
    }
    if (this.fakeBlackoutTimeout) {
      clearTimeout(this.fakeBlackoutTimeout);
      this.fakeBlackoutTimeout = null;
    }
    if (this.pierSignTimeout) {
      clearTimeout(this.pierSignTimeout);
      this.pierSignTimeout = null;
    }
    if (this.stowawayAmbushTimeout) {
      clearTimeout(this.stowawayAmbushTimeout);
      this.stowawayAmbushTimeout = null;
    }
    this.clearRowingAudioTimers();
    if (this.jumpscareTimeout) {
      clearTimeout(this.jumpscareTimeout);
      this.jumpscareTimeout = null;
    }
    if (this.revealShakeTimeout) {
      clearTimeout(this.revealShakeTimeout);
      this.revealShakeTimeout = null;
    }
    this.soloDepartTimer = null;
  }

  private clearRowingAudioTimers(): void {
    for (const t of this.rowingAudioTimers) {
      clearTimeout(t);
    }
    this.rowingAudioTimers = [];
  }

  private shuffle<T>(arr: T[]): T[] {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}
