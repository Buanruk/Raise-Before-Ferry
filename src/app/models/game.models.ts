export type EntityId =
  | 'survivor'
  | 'survivor_elder'
  | 'survivor_injured'
  | 'survivor_child'
  | 'ghost_headless'
  | 'ghost_spiral'
  | 'ghost_runner_chase'
  | 'ghost_crawler_hand'
  | 'ghost_lantern'
  | 'ghost_hunchback'
  | 'ghost_blink'
  | 'ghost_mask'
  | 'ghost_drowned'
  | 'ghost_twins'
  | 'ghost_monk'
  | 'ghost_sadeko'
  | 'ghost_jhorror';

export type EntityCategory = 'survivor' | 'ghost';

export interface EntityDefinition {
  id: EntityId;
  nameTh: string;
  nameEn: string;
  category: EntityCategory;
  assetPath: string;
  sheetPath: string;
  frameDurationSec: number;
  frameAspectRatio: number; // width / height of a single frame
  gridRows?: number; // 1 for 4x1 strip, 2 for 4x2 grid
  disguisedAssetPath?: string;
  isWideSprite?: boolean;
  baseHeightRatio?: number;
}

export type GamePhase = 'title' | 'intro' | 'playing' | 'jumpscare' | 'ending';

export type EndingType = 'all_saved' | 'escaped' | 'killed';

export type DeathReason =
  | 'ghost_boarded'
  | 'lift_too_late'
  | 'empty_pier_timeout'
  | 'dawn_timeout'
  | 'stowaway_attack';

export type EncounterKind =
  | 'solo_survivor'
  | 'solo_ghost'
  | 'disguised_mimic'
  | 'stowaway_mimic'
  | 'rule_breaker'
  | 'empty_pier'
  | 'double_bait'
  | 'runner_chase';

export interface PierActorPlan {
  entityId: EntityId;
  role: 'solo' | 'lead' | 'chaser';
  side?: 'left' | 'right';
  startDelaySec?: number;
  disguisedAs?: 'survivor' | 'survivor_elder' | 'survivor_injured' | 'survivor_child';
}

export interface PierPlan {
  pierNumber: number;
  kind: EncounterKind;
  actors: PierActorPlan[];
}

export type MotionStyle = 'walk' | 'slow' | 'limp' | 'run' | 'still' | 'crawl' | 'rise';

export type TransformState = 'none' | 'pausing' | 'distorting' | 'transformed';
export type LungeState = 'none' | 'telegraph' | 'lunging';
export type SubtleCueType = 'short_shadow' | 'micro_twitch' | 'lantern_flutter';

export interface ActiveActor {
  uid: string;
  entityId: EntityId;
  category: EntityCategory;
  role: 'solo' | 'lead' | 'chaser';
  progress: number;
  visible: boolean;
  startDelaySec: number;
  elapsedSec: number;
  currentSheetPath: string;
  currentFrameDurationSec: number;
  currentFrameAspectRatio: number;
  revealed: boolean;
  boarded: boolean;
  side: 'center' | 'left' | 'right';
  horizontalOffsetPct: number;
  speed: number;
  stretchY: number;
  glitching: boolean;
  motionStyle: MotionStyle;
  blinkTimer: number;
  blinkPhase: 'idle' | 'obscured';
  blinkFrameIndex: number; // 0..3 stepped on warp
  isWideSprite: boolean;
  baseHeightRatio: number;
  // Mid-Pier Transformation (Disguised Mimic)
  isDisguisedMimic: boolean;
  disguisedAs?: 'survivor' | 'survivor_elder' | 'survivor_injured' | 'survivor_child';
  transformTriggerProgress: number;
  transformState: TransformState;
  transformTimer: number;
  subtleCueType?: SubtleCueType;
  subtleCueActive: boolean;
  postTransformSpeedMult: number;
  // Terrifying Ghost Lunge
  lungeState: LungeState;
  lungeTimer: number;
  lungeElapsed: number;
  lungeTargetDuration: number;
  // 4x2 sheet custom frame control & special gaits
  gridRows: number;
  customFrameCol?: number;
  customFrameRow?: number;
  stopGoTimer?: number;
  stopGoPaused?: boolean;
  // Unpredictability & Psychological Tension
  lungeThreshold?: number;
  fogSkipDone?: boolean;
  fogSkipTimer?: number;
  isRedHerringFlinch?: boolean;
  isStowaway?: boolean;
}

export interface StatusBanner {
  text: string;
  tone: 'info' | 'safe' | 'danger';
}

export const ENTITY_LIST: EntityDefinition[] = [
  // Survivors (4)
  {
    id: 'survivor',
    nameTh: 'ผู้โดยสารชุดกันฝน',
    nameEn: 'Raincoat Survivor',
    category: 'survivor',
    assetPath: 'assets/survivor.png',
    sheetPath: 'assets/survivor_sheet.png',
    frameDurationSec: 0.75,
    frameAspectRatio: 0.4444, // 2688x1512 -> 672x1512 per frame
    baseHeightRatio: 1.0,
  },
  {
    id: 'survivor_elder',
    nameTh: 'คุณป้าหลังค่อม',
    nameEn: 'Elderly Passenger',
    category: 'survivor',
    assetPath: 'assets/survivor_elder.png',
    sheetPath: 'assets/survivor_elder_sheet.png',
    frameDurationSec: 1.1,
    frameAspectRatio: 1.0,
    baseHeightRatio: 0.92,
  },
  {
    id: 'survivor_injured',
    nameTh: 'ผู้บาดเจ็บเปื้อนเลือด',
    nameEn: 'Injured Survivor',
    category: 'survivor',
    assetPath: 'assets/survivor_injured.png',
    sheetPath: 'assets/survivor_injured_sheet.png',
    frameDurationSec: 0.9,
    frameAspectRatio: 1.0,
    baseHeightRatio: 1.0,
  },
  {
    id: 'survivor_child',
    nameTh: 'เด็กน้อยถือตุ๊กตา',
    nameEn: 'Child with Doll',
    category: 'survivor',
    assetPath: 'assets/survivor_child.png',
    sheetPath: 'assets/survivor_child_sheet.png',
    frameDurationSec: 0.85,
    frameAspectRatio: 1.0,
    baseHeightRatio: 0.8,
  },

  // Ghosts & Anomalies (10)
  {
    id: 'ghost_headless',
    nameTh: 'เงาไร้หัว',
    nameEn: 'Headless Silhouette',
    category: 'ghost',
    assetPath: 'assets/ghost_headless.png',
    sheetPath: 'assets/ghost_headless_sheet.png',
    frameDurationSec: 0.8,
    frameAspectRatio: 1.0,
    disguisedAssetPath: 'assets/survivor_sheet.png',
    baseHeightRatio: 1.04,
  },
  {
    id: 'ghost_spiral',
    nameTh: 'ผีหน้าเกลียว',
    nameEn: 'Spiral Face',
    category: 'ghost',
    assetPath: 'assets/ghost_spiral.png',
    sheetPath: 'assets/ghost_spiral_sheet.png',
    frameDurationSec: 0.7,
    frameAspectRatio: 1.0,
    disguisedAssetPath: 'assets/survivor_sheet.png',
    baseHeightRatio: 1.02,
  },
  {
    id: 'ghost_runner_chase',
    nameTh: 'เงาผู้ไล่ล่า',
    nameEn: 'The Chaser',
    category: 'ghost',
    assetPath: 'assets/ghost_runner_chase.png',
    sheetPath: 'assets/ghost_runner_chase_sheet.png',
    frameDurationSec: 0.45,
    frameAspectRatio: 1.0,
    baseHeightRatio: 1.06,
  },
  {
    id: 'ghost_crawler_hand',
    nameTh: 'มือเกาะใต้สะพาน',
    nameEn: 'Pier Crawler Hand',
    category: 'ghost',
    assetPath: 'assets/ghost_crawler_hand.png',
    sheetPath: 'assets/ghost_crawler_hand_sheet.png',
    frameDurationSec: 0.8,
    frameAspectRatio: 1.0,
    isWideSprite: true,
    baseHeightRatio: 0.78,
  },
  {
    id: 'ghost_lantern',
    nameTh: 'ผีหัวโคมไฟ',
    nameEn: 'Red Lantern Phantom',
    category: 'ghost',
    assetPath: 'assets/ghost_lantern.png',
    sheetPath: 'assets/ghost_lantern_sheet.png',
    frameDurationSec: 0.85,
    frameAspectRatio: 1.0,
    baseHeightRatio: 1.04,
  },
  {
    id: 'ghost_hunchback',
    nameTh: 'ผีหลังค่อมยืดตัว',
    nameEn: 'Stretching Hunchback',
    category: 'ghost',
    assetPath: 'assets/ghost_hunchback.png',
    sheetPath: 'assets/ghost_hunchback_sheet.png',
    frameDurationSec: 0.75,
    frameAspectRatio: 1.0,
    disguisedAssetPath: 'assets/survivor_elder_sheet.png',
    baseHeightRatio: 1.04,
  },
  {
    id: 'ghost_blink',
    nameTh: 'ผีกะพริบ',
    nameEn: 'Blink Stalker',
    category: 'ghost',
    assetPath: 'assets/ghost_blink.png',
    sheetPath: 'assets/ghost_blink_sheet.png',
    frameDurationSec: 0.9,
    frameAspectRatio: 1.0,
    baseHeightRatio: 1.03,
  },
  {
    id: 'ghost_mask',
    nameTh: 'ผีหน้ากากยันต์',
    nameEn: 'Talisman Mask Ghost',
    category: 'ghost',
    assetPath: 'assets/ghost_mask.png',
    sheetPath: 'assets/ghost_mask_sheet.png',
    frameDurationSec: 0.85,
    frameAspectRatio: 1.0,
    disguisedAssetPath: 'assets/survivor_sheet.png',
    baseHeightRatio: 1.02,
  },
  {
    id: 'ghost_drowned',
    nameTh: 'ผีใต้น้ำ',
    nameEn: 'Drowned Spirit',
    category: 'ghost',
    assetPath: 'assets/ghost_drowned.png',
    sheetPath: 'assets/ghost_drowned_sheet.png',
    frameDurationSec: 0.9,
    frameAspectRatio: 1.0,
    isWideSprite: true,
    baseHeightRatio: 0.82,
  },
  {
    id: 'ghost_twins',
    nameTh: 'ร่างแฝด',
    nameEn: 'The Twins',
    category: 'ghost',
    assetPath: 'assets/ghost_twins.png',
    sheetPath: 'assets/ghost_twins_sheet.png',
    frameDurationSec: 0.9,
    frameAspectRatio: 1.0,
    isWideSprite: true,
    baseHeightRatio: 0.96,
  },
  {
    id: 'ghost_monk',
    nameTh: 'พระธุดงค์ปริศนา',
    nameEn: 'Cursed Monk',
    category: 'ghost',
    assetPath: 'assets/ghost_monk_sheet.png',
    sheetPath: 'assets/ghost_monk_sheet.png',
    frameDurationSec: 0.95,
    frameAspectRatio: 0.89,
    gridRows: 2,
    baseHeightRatio: 1.04,
  },
  {
    id: 'ghost_sadeko',
    nameTh: 'ผีหลุมสะพาน',
    nameEn: 'Well Crawler',
    category: 'ghost',
    assetPath: 'assets/ghost_sadeko_sheet.png',
    sheetPath: 'assets/ghost_sadeko_sheet.png',
    frameDurationSec: 0.75,
    frameAspectRatio: 0.89,
    gridRows: 2,
    isWideSprite: true,
    baseHeightRatio: 0.96,
  },
  {
    id: 'ghost_jhorror',
    nameTh: 'หญิงชุดขาวอาฆาต',
    nameEn: 'Vengeful Spirit',
    category: 'ghost',
    assetPath: 'assets/ghost_jhorror_sheet.png',
    sheetPath: 'assets/ghost_jhorror_sheet.png',
    frameDurationSec: 0.85,
    frameAspectRatio: 0.89,
    gridRows: 2,
    baseHeightRatio: 1.02,
  },
];

export const ENTITY_MAP: Record<EntityId, EntityDefinition> = ENTITY_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<EntityId, EntityDefinition>,
);

export const ALL_PRELOAD_ASSETS: string[] = [
  'assets/bg_pier.png',
  'assets/bg_piersplit.png',
  'assets/ending_home_pier.png',
  'assets/char_ferryman.png',
  'assets/char_keeper.png',
  'assets/jumpscare_face_sheet.png',
  ...ENTITY_LIST.map((e) => e.sheetPath),
];

export const MAX_SURVIVORS = 10;
export const START_PIER = 20;
export const FINAL_PIER = 1;
export const EMPTY_PIER_LIMIT_SEC = 8.0;
export const VOYAGE_TIME_LIMIT_SEC = 210;
