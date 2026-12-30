import React, { useEffect, useRef, useState } from 'react';
import {
  BrickWall,
  Crosshair,
  Flame,
  Moon,
  Play,
  Shield,
  Skull,
  Sparkles,
  Star,
  Sun,
  Zap,
} from 'lucide-react';
import {
  EstadoPartida,
  IdCarta,
  REGLAS,
  bonoFaseDeLider,
  estadisticasLiderActual,
  reproducirSonido,
  vidaAstroBatalla,
} from '../game';

// Arena vertical ampliada
const ARENA_W = 640;
const ARENA_H = 920;
const MID_Y = ARENA_H / 2;

// Orbes de la Vida (Sol / Luna gigantes estáticos que ocupan 70% de los extremos superior/inferior)
const LIFE_ORB_W = ARENA_W * 0.7; // 448px
const LIFE_ORB_HALF_W = LIFE_ORB_W / 2; // 224px
const LIFE_ORB_X_MIN = ARENA_W / 2 - LIFE_ORB_HALF_W; // 96
const LIFE_ORB_X_MAX = ARENA_W / 2 + LIFE_ORB_HALF_W; // 544
const LIFE_ORB_DEPTH = 48; // casi no invade el espacio de batalla
const NODE_OFFSET_X = 166;
const NODE_SIDE_R = 24;
const NODE_CENTER_R = 30;
const CENTER_ABILITY_BONUS = 3; // +3 de daño solo de la habilidad fuerte

// Límites de movimiento libre (hasta la mitad inferior de cada mitad, delante del orbe de vida)
const PLAYER_MIN_Y = Math.round(MID_Y + (ARENA_H - MID_Y) * 0.5); // 690
const PLAYER_MAX_Y = ARENA_H - 96; // 824
const PLAYER_BASE_Y = ARENA_H - 118; // 802

const RIVAL_MIN_Y = 98;
const RIVAL_MAX_Y = Math.round(MID_Y * 0.5); // 230
const RIVAL_BASE_Y = 128;

// Radio del cuerpo del legendario que frena disparos fugaces (no la habilidad fuerte)
const PLAYER_BLOCK_R = 38;
const RIVAL_BLOCK_R = 38;

// Agarre del personaje para bloquear posición y apuntar en cualquier ángulo
const PLAYER_LOCK_GRAB_R = 68;
const MAX_AIM_ANGLE = 1.48; // ~85 grados hacia los costados

const LEGENDARY_HP_MAX = 30;
const CARGA_MAX = 10;
const SPECIAL_DMG = 5;

// Órbita de óvalo aplastado para los orbes Verde (Doble) y Morado (Gigante)
const ORB_SIDE_R = 32;
const ORB_ORBIT_RX = 252;
const ORB_ORBIT_RY = 58;
const ORB_ORBIT_SPEED = 0.54; // rad/s
const ORB_TOGGLE_INTERVAL = 3.0;

const MAX_STORED_POWERS = 3;

// Disparos fugaces más brillantes, rápidos y grandes
const SHOOT_SPEED = 670;
const SHOOT_RADIUS = 7.8;
const SHOOT_COOLDOWN = 0.2;

const SPECIAL_SPEED = 810;
const SPECIAL_RADIUS = 32;
const SPECIAL_GIANT_RADIUS = 52;
const SPECIAL_HYBRID_RADIUS = 44;

const ASTRAL_VERTICAL_BG = '/src/assets/images/astral_sky_vertical_1798580161016.jpg';

const RETRATO_RIVAL: Record<string, string> = {
  Kopos: '/src/assets/images/kopos_astral_realistic_1798516136022.jpg',
  Neevas: '/src/assets/images/neevas_astral_realistic_1798516136269.jpg',
};

const BACK_POV_ART: Record<string, string> = {
  Kopos: '/src/assets/images/kopos_back_pov_2d_v2_1798582702431.jpg',
  Neevas: '/src/assets/images/neevas_back_pov_2d_1798582670356.jpg',
};

export interface ResultadoBatallaAstral {
  golpesHumano: number;
  golpesRival: number;
  ultimoGolpeador: 0 | 1;
  obstaculosRotos: number;
  vidaAstroMax: number;
  ganadorSerie?: 0 | 1;
  victoriasSerie?: [number, number];
}

interface AstralTennisBattleProps {
  estado: EstadoPartida;
  sonidoActivo: boolean;
  reducirAnimaciones?: boolean;
  onCartaCielo: (id: IdCarta) => void;
  onFinalizar: (resultado: ResultadoBatallaAstral) => void;
}

type Etapa = 'INTRO' | 'JUGANDO' | 'KO_ASALTO' | 'RESULTADO_ASALTO' | 'RESULTADO_FINAL';
type CoverKind = 'estrella' | 'meteorito' | 'planeta';
type PowerOrbKind = 'cometa' | 'gemelas' | 'escudo' | 'muralla' | 'maldicion';
type CurseId = 'controles_invertidos' | 'velocidad_astral' | 'niebla_eclipse';
type SpecialTrait = 'doble' | 'gigante' | 'hibrido';

interface LifeNode {
  x: number;
  y: number;
  r: number;
  isCenter: boolean;
  hitFlash: number;
}

interface Projectile {
  id: number;
  owner: 0 | 1;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  dmg: number;
  special: boolean;
  giant: boolean;
  pierceAll: boolean;
  bouncesLeft: number;
  bounced: boolean;
  hitIds: Set<number>;
  trail: Array<{ x: number; y: number }>;
  rot: number;
}

interface SideOrbState {
  side: 0 | 1; // 0 = Verde (Doble), 1 = Morado (Gigante)
  x: number;
  y: number;
  r: number;
  active: boolean;
  hitFlash: number;
  recoil: number;
  pulsePhase: number;
}

interface Obstacle {
  id: number;
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  patrolVx: number;
  patrolVy: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
  r: number;
  hp: number;
  maxHp: number;
  category: 'cobertura' | 'poder' | 'muralla';
  coverKind?: CoverKind;
  powerKind?: PowerOrbKind;
  duenoMuralla?: 0 | 1;
  rot: number;
  rotSpeed: number;
  angVel: number;
  driftAmp: number;
  driftFreq: number;
  driftPhase: number;
  hitFlash: number;
  pulsePhase: number;
  angle?: number;
}

interface ImpactEffect {
  x: number;
  y: number;
  t: number;
  dur: number;
  color: string;
  soft: string;
  isSpecial: boolean;
  giant: boolean;
  critical: boolean;
}

interface EnergySpark {
  x: number;
  y: number;
  target: 0 | 1;
  t: number;
  dur: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  life: number;
  maxLife: number;
  ring?: boolean;
}

interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  big?: boolean;
  huge?: boolean;
}

interface BgMeteor {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  life: number;
  maxLife: number;
  color: string;
}

interface ActiveCurse {
  id: CurseId;
  afectado: 0 | 1;
  tiempo: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createLifeNodes(owner: 0 | 1): [LifeNode, LifeNode, LifeNode] {
  const isPlayer = owner === 0;
  const sideY = isPlayer ? ARENA_H - 32 : 32;
  const centerY = isPlayer ? ARENA_H - 46 : 46;
  return [
    { x: ARENA_W / 2 - NODE_OFFSET_X, y: sideY, r: NODE_SIDE_R, isCenter: false, hitFlash: 0 },
    { x: ARENA_W / 2, y: centerY, r: NODE_CENTER_R, isCenter: true, hitFlash: 0 },
    { x: ARENA_W / 2 + NODE_OFFSET_X, y: sideY, r: NODE_SIDE_R, isCenter: false, hitFlash: 0 },
  ];
}

const POWER_META: Record<
  PowerOrbKind,
  { label: string; short: string; color: string; glow: string; bg: string; border: string }
> = {
  cometa: {
    label: 'Ráfaga',
    short: 'Ráfaga',
    color: '#fde047',
    glow: '#f59e0b',
    bg: 'rgba(120, 53, 15, 0.92)',
    border: 'rgba(253, 224, 71, 0.78)',
  },
  gemelas: {
    label: 'Gemelas',
    short: 'Gemelas',
    color: '#7dd3fc',
    glow: '#0ea5e9',
    bg: 'rgba(12, 74, 110, 0.92)',
    border: 'rgba(125, 211, 252, 0.78)',
  },
  escudo: {
    label: 'Escudo',
    short: 'Escudo',
    color: '#6ee7b7',
    glow: '#10b981',
    bg: 'rgba(6, 78, 59, 0.92)',
    border: 'rgba(110, 231, 183, 0.78)',
  },
  muralla: {
    label: 'Muralla',
    short: 'Muralla',
    color: '#f0abfc',
    glow: '#c026d3',
    bg: 'rgba(88, 28, 135, 0.92)',
    border: 'rgba(240, 171, 252, 0.78)',
  },
  maldicion: {
    label: 'Maldición',
    short: 'Mald.',
    color: '#fda4af',
    glow: '#e11d48',
    bg: 'rgba(136, 19, 55, 0.92)',
    border: 'rgba(253, 164, 175, 0.78)',
  },
};

const CURSE_LABELS: Record<CurseId, string> = {
  controles_invertidos: 'Controles invertidos',
  velocidad_astral: 'Lluvia frenética',
  niebla_eclipse: 'Niebla del eclipse',
};

function renderPowerIcon(kind: PowerOrbKind, className = 'w-3.5 h-3.5') {
  if (kind === 'cometa') return <Zap className={className} />;
  if (kind === 'gemelas') return <Sparkles className={className} />;
  if (kind === 'escudo') return <Shield className={className} />;
  if (kind === 'muralla') return <BrickWall className={className} />;
  return <Skull className={className} />;
}

function getSpecialTrait(verde: number, morado: number): SpecialTrait {
  if (verde > morado) return 'doble';
  if (morado > verde) return 'gigante';
  return 'hibrido';
}

function spawnCoverObstacle(id: number, slotIndex: number): Obstacle {
  const kinds: CoverKind[] = ['estrella', 'meteorito', 'planeta'];
  const coverKind = kinds[slotIndex % kinds.length];
  const col = slotIndex % 4;
  const row = Math.floor(slotIndex / 4) % 2;
  const x = clamp(138 + col * 120 + (Math.random() - 0.5) * 32, 118, ARENA_W - 118);
  const y = clamp((row === 0 ? 316 : 604) + (Math.random() - 0.5) * 36, 276, 642);
  return {
    id,
    x,
    y,
    baseX: x,
    baseY: y,
    patrolVx: 0,
    patrolVy: 0,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    r: coverKind === 'planeta' ? 32 : coverKind === 'meteorito' ? 30 : 27,
    hp: 3,
    maxHp: 3,
    category: 'cobertura',
    coverKind,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() < 0.5 ? 1 : -1) * (0.35 + Math.random() * 0.45),
    angVel: 0,
    driftAmp: 12 + Math.random() * 14,
    driftFreq: 0.62 + Math.random() * 0.45,
    driftPhase: Math.random() * Math.PI * 2,
    hitFlash: 0,
    pulsePhase: Math.random() * Math.PI * 2,
  };
}

function spawnPowerOrb(id: number, idx: number, existing: PowerOrbKind[] = []): Obstacle {
  const pool: PowerOrbKind[] = ['cometa', 'gemelas', 'escudo', 'muralla', 'maldicion'];
  const fresh = pool.filter((k) => !existing.includes(k));
  const pickFrom = fresh.length > 0 ? fresh : pool;
  const powerKind = pickFrom[Math.floor(Math.random() * pickFrom.length)];
  const xSlots = [190, ARENA_W / 2, ARENA_W - 190];
  const x = clamp(xSlots[idx % xSlots.length] + (Math.random() - 0.5) * 44, 138, ARENA_W - 138);
  const y = clamp(MID_Y + (idx % 2 === 0 ? -96 : 96) + (Math.random() - 0.5) * 24, MID_Y - 118, MID_Y + 118);
  const speedX = (idx % 2 === 0 ? 1 : -1) * (58 + Math.random() * 28);
  const speedY = (Math.random() < 0.5 ? 1 : -1) * (20 + Math.random() * 16);
  return {
    id,
    x,
    y,
    baseX: x,
    baseY: y,
    patrolVx: speedX,
    patrolVy: speedY,
    ox: 0,
    oy: 0,
    vx: 0,
    vy: 0,
    r: 31,
    hp: 4,
    maxHp: 4,
    category: 'poder',
    powerKind,
    rot: 0,
    rotSpeed: 0.72,
    angVel: 0,
    driftAmp: 0,
    driftFreq: 0,
    driftPhase: 0,
    hitFlash: 0,
    pulsePhase: Math.random() * Math.PI * 2,
  };
}

function crearMurallaZigzag(dueno: 0 | 1, startId: number): Obstacle[] {
  const obs: Obstacle[] = [];
  const total = 7;
  const centerX = ARENA_W / 2;
  const baseY = dueno === 0 ? PLAYER_MIN_Y - 40 : RIVAL_MAX_Y + 40;
  const dir = dueno === 0 ? -1 : 1;
  for (let i = 0; i < total; i++) {
    const t = i - (total - 1) / 2;
    const x = centerX + t * 62;
    const y = baseY + (i % 2 === 0 ? 0 : 28 * dir) - Math.abs(t) * 6 * dir;
    obs.push({
      id: startId + i,
      x,
      y,
      baseX: x,
      baseY: y,
      patrolVx: 0,
      patrolVy: 0,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      r: 23,
      hp: 3,
      maxHp: 3,
      category: 'muralla',
      duenoMuralla: dueno,
      rot: 0,
      rotSpeed: 0,
      angVel: 0,
      driftAmp: 0,
      driftFreq: 0,
      driftPhase: 0,
      hitFlash: 0.85,
      pulsePhase: i * 0.4,
      angle: t * 0.14,
    });
  }
  return obs;
}

function crearObstaculosIniciales(): { obs: Obstacle[]; nextId: number } {
  const obs: Obstacle[] = [];
  let nextId = 1;
  for (let i = 0; i < 4; i++) {
    obs.push(spawnCoverObstacle(nextId++, i));
  }
  const p1 = spawnPowerOrb(nextId++, 0);
  const p2 = spawnPowerOrb(nextId++, 1, [p1.powerKind!]);
  const p3 = spawnPowerOrb(nextId++, 2, [p1.powerKind!, p2.powerKind!]);
  obs.push(p1, p2, p3);
  return { obs, nextId };
}

function crearOrbesLaterales(): [SideOrbState, SideOrbState] {
  return [
    {
      side: 0, // Verde (Doble)
      x: ARENA_W / 2 - ORB_ORBIT_RX,
      y: MID_Y,
      r: ORB_SIDE_R,
      active: true,
      hitFlash: 0,
      recoil: 0,
      pulsePhase: 0,
    },
    {
      side: 1, // Morado (Gigante)
      x: ARENA_W / 2 + ORB_ORBIT_RX,
      y: MID_Y,
      r: ORB_SIDE_R,
      active: false,
      hitFlash: 0,
      recoil: 0,
      pulsePhase: Math.PI,
    },
  ];
}

export const AstralTennisBattle: React.FC<AstralTennisBattleProps> = ({
  estado,
  sonidoActivo,
  reducirAnimaciones = false,
  onCartaCielo,
  onFinalizar,
}) => {
  const humano = estado.jugadores[0];
  const rival = estado.jugadores[1];
  const hpMax = LEGENDARY_HP_MAX;
  const vidaAstroMax = estado.batalla?.vidaAstroMax ?? vidaAstroBatalla(estado);
  const ventajaEquinoccio: 0 | 1 = estado.batalla?.turno ?? 0;

  const esHumanoSolar = humano.lider === 'Kopos';
  const esRivalSolar = rival.lider === 'Kopos';
  const colorH = esHumanoSolar ? '#fbbf24' : '#38bdf8';
  const colorHSoft = esHumanoSolar ? '#fef08a' : '#bae6fd';
  const colorR = esRivalSolar ? '#fbbf24' : '#38bdf8';
  const colorRSoft = esRivalSolar ? '#fef08a' : '#bae6fd';
  const nombreEspecialH = esHumanoSolar ? 'Gran Sol' : 'Gran Luna';

  const danioCastilloPotencial = (idxGanador: 0 | 1) => {
    const j = estado.jugadores[idxGanador];
    return Math.min(
      REGLAS.maxDanioTerritorioLider,
      estadisticasLiderActual(estado).ataque + bonoFaseDeLider(estado, j)
    );
  };

  const cantAumento = humano.mano.filter((id) => id === 'aumento').length;
  const cantProteccion = humano.mano.filter((id) => id === 'proteccion').length;

  const [etapa, setEtapa] = useState<Etapa>('INTRO');
  const [autoDisparo, setAutoDisparo] = useState(false);
  const [victoriasSerie, setVictoriasSerie] = useState<[number, number]>([0, 0]);
  const [numeroAsalto, setNumeroAsalto] = useState(1);
  const [totalesSerie, setTotalesSerie] = useState({
    danio0: 0,
    danio1: 0,
    obstaculosRotos: 0,
    ultimoGanador: ventajaEquinoccio as 0 | 1,
    ultimoGolpeador: ventajaEquinoccio as 0 | 1,
    asaltoDanio0: 0,
    asaltoDanio1: 0,
  });

  const [hud, setHud] = useState({
    hp0: hpMax,
    hp1: hpMax,
    verde0: 0,
    morado0: 0,
    carga0: 0,
    carga1: 0,
    escudo0: 0,
    escudo1: 0,
    rafaga0: 0,
    gemelas0: 0,
    poderes0: [] as PowerOrbKind[],
    orbTimeLeft: ORB_TOGGLE_INTERVAL,
    orbActiveSide: 0 as 0 | 1,
    curse: null as ActiveCurse | null,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const playerImgRef = useRef<HTMLImageElement | null>(null);
  const rivalImgRef = useRef<HTMLImageElement | null>(null);
  const sonidoRef = useRef(sonidoActivo);
  const reducirRef = useRef(reducirAnimaciones);
  const etapaRef = useRef<Etapa>('INTRO');
  const autoFireRef = useRef(false);
  const faseRef = useRef(estado.fase);

  sonidoRef.current = sonidoActivo;
  reducirRef.current = reducirAnimaciones;
  autoFireRef.current = autoDisparo;
  faseRef.current = estado.fase;

  const initObs = useRef(crearObstaculosIniciales());

  const gRef = useRef({
    projectiles: [] as Projectile[],
    obstacles: initObs.current.obs,
    sideOrbs: crearOrbesLaterales(),
    lifeNodes: [createLifeNodes(0), createLifeNodes(1)] as [[LifeNode, LifeNode, LifeNode], [LifeNode, LifeNode, LifeNode]],
    lifeOrbFlash: [0, 0] as [number, number],
    orbOrbitAngle: Math.PI, // Verde arranca en izquierda, Morado en derecha
    orbToggleTimer: ORB_TOGGLE_INTERVAL,
    orbActiveSide: 0 as 0 | 1,
    impacts: [] as ImpactEffect[],
    sparks: [] as EnergySpark[],
    particles: [] as Particle[],
    texts: [] as FloatingText[],
    bgMeteors: [] as BgMeteor[],
    bgStars: Array.from({ length: 150 }, (_, i) => ({
      x: ((i * 197.31) % 1) * ARENA_W,
      y: ((i * 353.77) % 1) * ARENA_H,
      r: 0.7 + ((i * 31) % 10) * 0.16,
      tw: i * 0.73,
      layer: (i % 3) + 1,
    })),
    nextProjId: 1,
    nextObsId: initObs.current.nextId,
    playerX: ARENA_W / 2,
    playerY: PLAYER_BASE_Y,
    playerTargetX: ARENA_W / 2,
    playerTargetY: PLAYER_BASE_Y,
    playerVx: 0,
    playerRecoil: 0,
    playerBlockFlash: 0,
    rivalX: ARENA_W / 2,
    rivalY: RIVAL_BASE_Y,
    rivalVx: 0,
    rivalDirX: 1,
    rivalDirY: 0,
    rivalRecoil: 0,
    rivalBlockFlash: 0,
    rivalStrafeTimer: 1.0,
    rivalPowerCd: 2.2,
    aimX: ARENA_W / 2,
    aimY: RIVAL_BASE_Y,
    aimLockMode: false, // True cuando mantienes presionado al personaje para apuntar fijo
    hp: [hpMax, hpMax] as [number, number],
    orbHitsVerde: [0, 0] as [number, number],
    orbHitsMorado: [0, 0] as [number, number],
    escudo: [0, 0] as [number, number],
    rafaga: [0, 0] as [number, number],
    gemelas: [0, 0] as [number, number],
    poderesGuardados: [[], []] as [PowerOrbKind[], PowerOrbKind[]],
    coberturasRotas: [0, 0] as [number, number],
    fireCd: [0.1, 0.68] as [number, number],
    danioInfligido: [0, 0] as [number, number],
    obstaculosRotos: 0,
    ultimoGolpeador: ventajaEquinoccio as 0 | 1,
    curse: null as ActiveCurse | null,
    keys: { left: false, right: false, up: false, down: false, fire: false },
    pointerDown: false,
    pointerActive: false,
    shake: 0,
    hitStop: 0,
    flashAlpha: 0,
    flashColor: '#ffffff',
    koTimer: 0,
    koVictim: 1 as 0 | 1,
    respawnTimer: 2.6,
    powerRespawnTimer: 4.8,
    meteorTimer: 1.8,
    time: 0,
    lastHudSync: 0,
  });

  useEffect(() => {
    const bg = new Image();
    bg.referrerPolicy = 'no-referrer';
    bg.src = ASTRAL_VERTICAL_BG;
    bg.onload = () => {
      bgImgRef.current = bg;
    };

    const pImg = new Image();
    pImg.referrerPolicy = 'no-referrer';
    pImg.src = BACK_POV_ART[humano.lider];
    pImg.onload = () => {
      playerImgRef.current = pImg;
    };

    const rImg = new Image();
    rImg.referrerPolicy = 'no-referrer';
    rImg.src = BACK_POV_ART[rival.lider];
    rImg.onload = () => {
      rivalImgRef.current = rImg;
    };
  }, [humano.lider, rival.lider]);

  const totalCharge = (owner: 0 | 1) => {
    const g = gRef.current;
    return g.orbHitsVerde[owner] + g.orbHitsMorado[owner];
  };

  const syncHud = () => {
    const g = gRef.current;
    setHud({
      hp0: Math.max(0, Math.ceil(g.hp[0])),
      hp1: Math.max(0, Math.ceil(g.hp[1])),
      verde0: g.orbHitsVerde[0],
      morado0: g.orbHitsMorado[0],
      carga0: g.orbHitsVerde[0] + g.orbHitsMorado[0],
      carga1: g.orbHitsVerde[1] + g.orbHitsMorado[1],
      escudo0: g.escudo[0],
      escudo1: g.escudo[1],
      rafaga0: g.rafaga[0],
      gemelas0: g.gemelas[0],
      poderes0: [...g.poderesGuardados[0]],
      orbTimeLeft: Math.max(0, g.orbToggleTimer),
      orbActiveSide: g.orbActiveSide,
      curse: g.curse ? { ...g.curse } : null,
    });
  };

  const spawnBurst = (
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin: number,
    speedMax: number,
    withRing = false
  ) => {
    const g = gRef.current;
    const mult = reducirRef.current ? 0.45 : 1;
    if (withRing) {
      g.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 10,
        color,
        life: 0.42,
        maxLife: 0.42,
        ring: true,
      });
    }
    const n = Math.max(4, Math.round(count * mult));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.28 + Math.random() * 0.44;
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 4.5,
        color,
        life: maxLife,
        maxLife,
      });
    }
  };

  const spawnText = (
    x: number,
    y: number,
    text: string,
    color: string,
    big = false,
    huge = false
  ) => {
    gRef.current.texts.push({
      x: clamp(x, 96, ARENA_W - 96),
      y: clamp(y, 68, ARENA_H - 96),
      vy: huge ? -58 : big ? -44 : -34,
      text,
      color,
      life: huge ? 1.4 : big ? 1.15 : 0.82,
      maxLife: huge ? 1.4 : big ? 1.15 : 0.82,
      big,
      huge,
    });
  };

  const computeAimAngle = (owner: 0 | 1): number => {
    const g = gRef.current;
    if (owner === 0) {
      const dx = g.aimX - g.playerX;
      const dy = g.aimY - (g.playerY - 34);
      if (dy >= -10) {
        return clamp(Math.atan2(dx, 14), -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
      }
      return clamp(Math.atan2(dx, -dy), -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
    }
    // Rival apunta al orbe activo en movimiento, o al nódulo central (+3) del jugador
    let targetX = ARENA_W / 2 + (Math.random() - 0.5) * 260;
    let targetY = ARENA_H - 36;
    const activeOrb = g.sideOrbs[g.orbActiveSide];
    if (totalCharge(1) < CARGA_MAX && activeOrb && Math.random() < 0.48) {
      targetX = activeOrb.x;
      targetY = activeOrb.y;
    } else if (Math.random() < 0.36) {
      targetX = g.lifeNodes[0][1].x;
      targetY = g.lifeNodes[0][1].y;
    }
    return clamp(Math.atan2(targetX - g.rivalX, targetY - (g.rivalY + 34)), -MAX_AIM_ANGLE, MAX_AIM_ANGLE);
  };

  const fireShootingStar = (owner: 0 | 1) => {
    const g = gRef.current;
    const baseAngle = computeAimAngle(owner);
    const sx = owner === 0 ? g.playerX : g.rivalX;
    const sy = owner === 0 ? g.playerY - 40 : g.rivalY + 38;
    const dirY = owner === 0 ? -1 : 1;
    const speedMult = g.curse?.id === 'velocidad_astral' ? 1.24 : 1;
    const speed = SHOOT_SPEED * speedMult;
    const twin = g.gemelas[owner] > 0;
    const angles = twin ? [baseAngle - 0.14, baseAngle + 0.14] : [baseAngle];

    for (const a of angles) {
      const vx = Math.sin(a) * speed;
      const vy = Math.cos(a) * speed * dirY;
      g.projectiles.push({
        id: g.nextProjId++,
        owner,
        x: sx + Math.sin(a) * 16,
        y: sy + Math.cos(a) * dirY * 16,
        vx,
        vy,
        r: SHOOT_RADIUS,
        dmg: 1,
        special: false,
        giant: false,
        pierceAll: false,
        bouncesLeft: 1,
        bounced: false,
        hitIds: new Set(),
        trail: [],
        rot: Math.atan2(vy, vx),
      });
    }

    if (owner === 0) {
      g.playerRecoil = 1;
      reproducirSonido('bounce_astral', sonidoRef.current);
    } else {
      g.rivalRecoil = 1;
    }
  };

  const lanzarEspecial = (owner: 0 | 1) => {
    const g = gRef.current;
    if (etapaRef.current !== 'JUGANDO') return;
    const total = g.orbHitsVerde[owner] + g.orbHitsMorado[owner];
    if (total < CARGA_MAX) return;

    const trait = getSpecialTrait(g.orbHitsVerde[owner], g.orbHitsMorado[owner]);
    const isDouble = trait === 'doble' || trait === 'hibrido';
    const isGiant = trait === 'gigante' || trait === 'hibrido';

    g.orbHitsVerde[owner] = 0;
    g.orbHitsMorado[owner] = 0;

    // Rival apunta al nódulo central (+3) del jugador con su habilidad fuerte
    const baseAngle =
      owner === 0
        ? computeAimAngle(0)
        : clamp(
            Math.atan2(g.lifeNodes[0][1].x - g.rivalX, g.lifeNodes[0][1].y - g.rivalY),
            -0.95,
            0.95
          );
    const sx = owner === 0 ? g.playerX : g.rivalX;
    const sy = owner === 0 ? g.playerY - 56 : g.rivalY + 54;
    const dirY = owner === 0 ? -1 : 1;

    const orbR =
      trait === 'hibrido'
        ? SPECIAL_HYBRID_RADIUS
        : isGiant
          ? SPECIAL_GIANT_RADIUS
          : SPECIAL_RADIUS;
    const angles = isDouble ? [baseAngle - 0.16, baseAngle + 0.16] : [baseAngle];

    for (const a of angles) {
      g.projectiles.push({
        id: g.nextProjId++,
        owner,
        x: sx + Math.sin(a) * (isDouble ? 20 : 0),
        y: sy,
        vx: Math.sin(a) * SPECIAL_SPEED,
        vy: Math.cos(a) * SPECIAL_SPEED * dirY,
        r: orbR,
        dmg: SPECIAL_DMG,
        special: true,
        giant: isGiant,
        pierceAll: true,
        bouncesLeft: 999, // Rebota hasta salir de la vista
        bounced: false,
        hitIds: new Set(),
        trail: [],
        rot: 0,
      });
    }

    const col =
      trait === 'doble'
        ? '#6ee7b7'
        : trait === 'gigante'
          ? '#d8b4fe'
          : owner === 0
            ? colorHSoft
            : colorRSoft;
    const esSolar = owner === 0 ? esHumanoSolar : esRivalSolar;
    const tag =
      trait === 'hibrido'
        ? '¡DOBLE GIGANTE!'
        : trait === 'doble'
          ? `¡${esSolar ? 'DOBLE SOL' : 'DOBLE LUNA'}!`
          : `¡${esSolar ? 'SOL GIGANTE' : 'LUNA GIGANTE'}!`;
    g.shake = Math.max(g.shake, reducirRef.current ? 4 : isGiant ? 16 : 12);
    if (owner === 0) g.playerRecoil = 1.9;
    else g.rivalRecoil = 1.9;
    spawnBurst(sx, sy, col, isGiant ? 34 : 26, 75, 290, true);
    spawnText(sx, owner === 0 ? sy - 32 : sy + 32, tag, col, true);
    reproducirSonido('poder_astral', sonidoRef.current);
    syncHud();
  };

  const otorgarPoder = (owner: 0 | 1, kind: PowerOrbKind, ox: number, oy: number) => {
    const g = gRef.current;
    const meta = POWER_META[kind];
    if (g.poderesGuardados[owner].length >= MAX_STORED_POWERS) {
      if (owner === 0) {
        spawnBurst(ox, oy, meta.color, 12, 40, 150);
        spawnText(ox, oy, 'Ranuras llenas (usa 1-3)', '#fde68a');
        reproducirSonido('obstaculo_roto', sonidoRef.current);
      }
      return;
    }
    g.poderesGuardados[owner].push(kind);
    spawnBurst(ox, oy, meta.color, 20, 60, 230, true);
    if (owner === 0) {
      spawnText(ox, oy, `+ ${meta.label.toUpperCase()}`, meta.color, true);
      reproducirSonido('poder_astral', sonidoRef.current);
    }
    syncHud();
  };

  const usarPoderGuardado = (owner: 0 | 1, index: number) => {
    if (etapaRef.current !== 'JUGANDO') return;
    const g = gRef.current;
    const slot = g.poderesGuardados[owner];
    if (index < 0 || index >= slot.length) return;
    const [kind] = slot.splice(index, 1);
    const meta = POWER_META[kind];
    const ox = owner === 0 ? g.playerX : g.rivalX;
    const oy = owner === 0 ? g.playerY - 40 : g.rivalY + 40;

    reproducirSonido('poder_astral', sonidoRef.current);

    if (kind === 'cometa') {
      g.rafaga[owner] = 6.0;
      spawnText(ox, oy - (owner === 0 ? 34 : -34), '¡RÁFAGA COMETA!', '#fde047', true);
    } else if (kind === 'gemelas') {
      g.gemelas[owner] = 6.5;
      spawnText(ox, oy - (owner === 0 ? 34 : -34), '¡DISPARO GEMELO!', '#7dd3fc', true);
    } else if (kind === 'escudo') {
      g.escudo[owner] = Math.min(8, g.escudo[owner] + 4);
      spawnText(ox, oy - (owner === 0 ? 34 : -34), '+4 ESCUDO ORBE', '#6ee7b7', true);
    } else if (kind === 'muralla') {
      const m = crearMurallaZigzag(owner, g.nextObsId);
      g.nextObsId += m.length + 1;
      g.obstacles.push(...m);
      spawnText(ox, oy - (owner === 0 ? 34 : -34), '¡MURALLA ZIGZAG!', '#f0abfc', true);
    } else if (kind === 'maldicion') {
      const rivalIdx: 0 | 1 = owner === 0 ? 1 : 0;
      const list: CurseId[] = ['controles_invertidos', 'velocidad_astral', 'niebla_eclipse'];
      const curseId = list[Math.floor(Math.random() * list.length)];
      g.curse = { id: curseId, afectado: rivalIdx, tiempo: 4.5 };
      g.shake = Math.max(g.shake, 9);
      spawnText(ARENA_W / 2, MID_Y - 12, `¡${CURSE_LABELS[curseId].toUpperCase()}!`, '#fda4af', true);
    }

    spawnBurst(ox, oy, meta.color, 24, 65, 250, true);
    syncHud();
  };

  const iniciarAsalto = (numAsalto: number) => {
    const g = gRef.current;
    const fresh = crearObstaculosIniciales();
    g.projectiles = [];
    g.obstacles = fresh.obs;
    g.nextObsId = fresh.nextId;
    g.sideOrbs = crearOrbesLaterales();
    g.lifeNodes = [createLifeNodes(0), createLifeNodes(1)];
    g.lifeOrbFlash = [0, 0];
    g.orbOrbitAngle = Math.PI;
    g.orbToggleTimer = ORB_TOGGLE_INTERVAL;
    g.orbActiveSide = 0;
    g.impacts = [];
    g.sparks = [];
    g.particles = [];
    g.texts = [];
    g.playerX = ARENA_W / 2;
    g.playerY = PLAYER_BASE_Y;
    g.playerTargetX = ARENA_W / 2;
    g.playerTargetY = PLAYER_BASE_Y;
    g.playerVx = 0;
    g.playerRecoil = 0;
    g.playerBlockFlash = 0;
    g.rivalX = ARENA_W / 2;
    g.rivalY = RIVAL_BASE_Y;
    g.rivalVx = 0;
    g.rivalDirX = 1;
    g.rivalDirY = 0;
    g.rivalRecoil = 0;
    g.rivalBlockFlash = 0;
    g.rivalPowerCd = 2.6;
    g.aimX = ARENA_W / 2;
    g.aimY = RIVAL_BASE_Y;
    g.aimLockMode = false;
    g.hp = [hpMax, hpMax];
    g.orbHitsVerde = [0, 0];
    g.orbHitsMorado = [0, 0];
    g.escudo = [0, 0];
    g.rafaga = [0, 0];
    g.gemelas = [0, 0];
    g.poderesGuardados = [[], []];
    g.coberturasRotas = [0, 0];
    g.fireCd = [0.2, 0.7];
    g.danioInfligido = [0, 0];
    g.obstaculosRotos = 0;
    g.curse = null;
    g.shake = 0;
    g.hitStop = 0;
    g.flashAlpha = 0;
    g.respawnTimer = 2.6;
    g.powerRespawnTimer = 4.8;

    setNumeroAsalto(numAsalto);
    etapaRef.current = 'JUGANDO';
    setEtapa('JUGANDO');
    reproducirSonido('fase', sonidoRef.current);
    syncHud();
  };

  const usarCartaBonus = (id: 'aumento' | 'proteccion') => {
    if (etapaRef.current !== 'JUGANDO') return;
    const g = gRef.current;
    if (id === 'aumento' && cantAumento > 0) {
      onCartaCielo('aumento');
      const rem = Math.max(0, CARGA_MAX - totalCharge(0));
      const add = Math.min(3, rem);
      if (g.orbActiveSide === 0) {
        g.orbHitsVerde[0] += Math.min(add, 2);
        g.orbHitsMorado[0] += Math.max(0, add - 2);
      } else {
        g.orbHitsMorado[0] += Math.min(add, 2);
        g.orbHitsVerde[0] += Math.max(0, add - 2);
      }
      spawnBurst(g.playerX, g.playerY - 30, colorHSoft, 18, 50, 210, true);
      spawnText(g.playerX, g.playerY - 72, `+${add || 3} CARGA ASTRAL`, colorHSoft, true);
      reproducirSonido('poder_astral', sonidoRef.current);
      syncHud();
    } else if (id === 'proteccion' && cantProteccion > 0) {
      onCartaCielo('proteccion');
      g.escudo[0] = Math.min(8, g.escudo[0] + 4);
      spawnBurst(ARENA_W / 2, ARENA_H - 46, '#6ee7b7', 16, 45, 180, true);
      spawnText(g.playerX, g.playerY - 72, '+4 ESCUDO ORBE', '#6ee7b7', true);
      reproducirSonido('escudo', sonidoRef.current);
      syncHud();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        gRef.current.keys.left = true;
        gRef.current.pointerActive = false;
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        gRef.current.keys.right = true;
        gRef.current.pointerActive = false;
      } else if (k === 'arrowup' || k === 'w') {
        e.preventDefault();
        gRef.current.keys.up = true;
        gRef.current.pointerActive = false;
      } else if (k === 'arrowdown' || k === 's') {
        e.preventDefault();
        gRef.current.keys.down = true;
        gRef.current.pointerActive = false;
      } else if (k === ' ') {
        e.preventDefault();
        if (!gRef.current.keys.fire) gRef.current.fireCd[0] = 0;
        gRef.current.keys.fire = true;
      } else if (k === 'e' || k === 'shift' || k === 'q') {
        e.preventDefault();
        lanzarEspecial(0);
      } else if (k === '1') {
        e.preventDefault();
        usarPoderGuardado(0, 0);
      } else if (k === '2') {
        e.preventDefault();
        usarPoderGuardado(0, 1);
      } else if (k === '3') {
        e.preventDefault();
        usarPoderGuardado(0, 2);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') gRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') gRef.current.keys.right = false;
      if (k === 'arrowup' || k === 'w') gRef.current.keys.up = false;
      if (k === 'arrowdown' || k === 's') gRef.current.keys.down = false;
      if (k === ' ') gRef.current.keys.fire = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = ARENA_W * dpr;
      canvas.height = ARENA_H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    let rafId = 0;
    let lastTime = performance.now();

    const applyDamageToLifeOrb = (
      victim: 0 | 1,
      baseDmg: number,
      hx: number,
      hy: number,
      isSpecial: boolean,
      isGiant: boolean,
      hitCenterNode: boolean
    ) => {
      const g = gRef.current;
      const attacker: 0 | 1 = victim === 0 ? 1 : 0;
      const bonusCrit = isSpecial && hitCenterNode ? CENTER_ABILITY_BONUS : 0;
      let dmg = baseDmg + bonusCrit;
      const isCrit = bonusCrit > 0;
      const mainCol = isCrit ? '#fef08a' : isGiant ? '#a855f7' : attacker === 0 ? colorH : colorR;
      const softCol = isCrit ? '#ffffff' : isGiant ? '#e9d5ff' : attacker === 0 ? colorHSoft : colorRSoft;

      if (g.escudo[victim] > 0) {
        const block = Math.min(g.escudo[victim], dmg);
        g.escudo[victim] -= block;
        dmg -= block;
        spawnBurst(hx, hy, '#6ee7b7', 16, 50, 210, true);
        spawnText(hx, hy + (victim === 0 ? -24 : 24), `Escudo -${block}`, '#6ee7b7');
        reproducirSonido('escudo', sonidoRef.current);
      }

      g.lifeOrbFlash[victim] = isSpecial ? 1.5 : 0.85;

      if (isSpecial) {
        g.impacts.push({
          x: hx,
          y: hy,
          t: 0,
          dur: isCrit ? 0.86 : isGiant ? 0.78 : 0.66,
          color: mainCol,
          soft: softCol,
          isSpecial: true,
          giant: isGiant || isCrit,
          critical: isCrit,
        });
        g.flashColor = softCol;
        g.flashAlpha = Math.max(g.flashAlpha, reducirRef.current ? 0.25 : isCrit ? 0.66 : isGiant ? 0.58 : 0.48);
        g.shake = Math.max(g.shake, reducirRef.current ? 5 : isCrit ? 30 : isGiant ? 25 : 20);
        g.hitStop = reducirRef.current ? 0 : isCrit ? 0.12 : 0.088;
        spawnBurst(hx, hy, softCol, isCrit ? 58 : 42, 95, isCrit ? 460 : 380, true);
        spawnBurst(hx, hy, '#ffffff', 26, 55, 310, false);
      }

      if (dmg <= 0) {
        syncHud();
        return;
      }

      g.hp[victim] = Math.max(0, g.hp[victim] - dmg);
      g.danioInfligido[attacker] += dmg;
      g.ultimoGolpeador = attacker;

      if (!isSpecial) {
        g.shake = Math.max(g.shake, reducirRef.current ? 2 : 6.5);
        g.hitStop = reducirRef.current ? 0 : 0.015;
        spawnBurst(hx, hy, victim === 0 ? '#fda4af' : colorHSoft, 14, 60, 195, true);
        g.impacts.push({
          x: hx,
          y: hy,
          t: 0,
          dur: 0.28,
          color: mainCol,
          soft: softCol,
          isSpecial: false,
          giant: false,
          critical: false,
        });
      }

      spawnText(
        hx,
        hy + (victim === 0 ? -42 : 42),
        isCrit ? `-${dmg} ¡NÚCLEO +3!` : isSpecial ? `-${dmg} ¡IMPACTO!` : `-${dmg}`,
        isCrit ? '#fef08a' : isSpecial ? '#fffbeb' : victim === 0 ? '#fda4af' : colorHSoft,
        isSpecial,
        isSpecial
      );
      reproducirSonido(isSpecial ? 'explosion_astro' : 'golpe_astro', sonidoRef.current);

      if (g.hp[victim] <= 0) {
        etapaRef.current = 'KO_ASALTO';
        setEtapa('KO_ASALTO');
        g.koTimer = reducirRef.current ? 0.95 : 1.65;
        g.koVictim = victim;
        g.projectiles = [];
        g.flashColor = victim === 0 ? colorHSoft : colorRSoft;
        g.flashAlpha = 0.8;
        g.shake = reducirRef.current ? 5 : 28;
        spawnBurst(ARENA_W / 2, victim === 0 ? ARENA_H - 36 : 36, victim === 0 ? colorHSoft : colorRSoft, 64, 95, 480, true);
        spawnBurst(ARENA_W / 2, victim === 0 ? ARENA_H - 36 : 36, '#ffffff', 36, 40, 300, false);
        reproducirSonido('explosion_astro', sonidoRef.current);
      }
      syncHud();
    };

    const update = (rawDt: number) => {
      const g = gRef.current;
      const dt = Math.min(0.032, rawDt);
      g.time += dt;

      g.meteorTimer -= dt;
      if (g.meteorTimer <= 0 && !reducirRef.current) {
        g.meteorTimer = 1.8 + Math.random() * 2.4;
        const fromLeft = Math.random() < 0.5;
        g.bgMeteors.push({
          x: fromLeft ? -30 : ARENA_W + 30,
          y: 60 + Math.random() * 520,
          vx: (fromLeft ? 1 : -1) * (245 + Math.random() * 190),
          vy: 130 + Math.random() * 110,
          len: 54 + Math.random() * 48,
          life: 1.4,
          maxLife: 1.4,
          color: Math.random() < 0.5 ? '#fde68a' : '#bae6fd',
        });
      }
      for (let i = g.bgMeteors.length - 1; i >= 0; i--) {
        const m = g.bgMeteors[i];
        m.life -= dt;
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (m.life <= 0) g.bgMeteors.splice(i, 1);
      }

      if (g.hitStop > 0) {
        g.hitStop = Math.max(0, g.hitStop - dt);
        return;
      }

      g.shake = Math.max(0, g.shake - dt * 34);
      g.flashAlpha = Math.max(0, g.flashAlpha - dt * 1.6);
      g.playerRecoil = Math.max(0, g.playerRecoil - dt * 6.5);
      g.rivalRecoil = Math.max(0, g.rivalRecoil - dt * 6.5);
      g.playerBlockFlash = Math.max(0, g.playerBlockFlash - dt * 4.5);
      g.rivalBlockFlash = Math.max(0, g.rivalBlockFlash - dt * 4.5);
      g.lifeOrbFlash[0] = Math.max(0, g.lifeOrbFlash[0] - dt * 3.0);
      g.lifeOrbFlash[1] = Math.max(0, g.lifeOrbFlash[1] - dt * 3.0);
      for (const side of [0, 1] as const) {
        for (const n of g.lifeNodes[side]) {
          n.hitFlash = Math.max(0, n.hitFlash - dt * 4.0);
        }
      }

      for (let i = g.impacts.length - 1; i >= 0; i--) {
        const imp = g.impacts[i];
        imp.t += dt;
        if (imp.t >= imp.dur) g.impacts.splice(i, 1);
      }

      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          g.particles.splice(i, 1);
          continue;
        }
        if (p.ring) p.size += dt * 240;
        else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.95;
          p.vy *= 0.95;
        }
      }
      for (let i = g.texts.length - 1; i >= 0; i--) {
        const t = g.texts[i];
        t.life -= dt;
        if (t.life <= 0) {
          g.texts.splice(i, 1);
          continue;
        }
        t.y += t.vy * dt;
        t.vy *= 0.94;
      }
      for (let i = g.sparks.length - 1; i >= 0; i--) {
        const sp = g.sparks[i];
        sp.t += dt;
        if (sp.t >= sp.dur) g.sparks.splice(i, 1);
      }

      // Movimiento orbital de los orbes Verde (Doble) y Morado (Gigante) en óvalo aplastado
      g.orbOrbitAngle += dt * ORB_ORBIT_SPEED;
      const orbAngles = [g.orbOrbitAngle, g.orbOrbitAngle + Math.PI];
      g.sideOrbs.forEach((orb, idx) => {
        orb.x = ARENA_W / 2 + Math.cos(orbAngles[idx]) * ORB_ORBIT_RX;
        orb.y = MID_Y + Math.sin(orbAngles[idx]) * ORB_ORBIT_RY;
        orb.hitFlash = Math.max(0, orb.hitFlash - dt * 4.5);
        orb.recoil = Math.max(0, orb.recoil - dt * 8);
        orb.pulsePhase += dt * (orb.active ? 4.4 : 1.1);
      });

      // Obstáculos y bloques de poder patrullando por la zona central
      for (const o of g.obstacles) {
        if (o.hitFlash > 0) o.hitFlash = Math.max(0, o.hitFlash - dt * 5);

        if (o.category === 'poder' && o.hp > 0) {
          o.baseX += o.patrolVx * dt;
          o.baseY += o.patrolVy * dt;
          if (o.baseX < 130) {
            o.baseX = 130;
            o.patrolVx = Math.abs(o.patrolVx);
          } else if (o.baseX > ARENA_W - 130) {
            o.baseX = ARENA_W - 130;
            o.patrolVx = -Math.abs(o.patrolVx);
          }
          if (o.baseY < MID_Y - 124) {
            o.baseY = MID_Y - 124;
            o.patrolVy = Math.abs(o.patrolVy);
          } else if (o.baseY > MID_Y + 124) {
            o.baseY = MID_Y + 124;
            o.patrolVy = -Math.abs(o.patrolVy);
          }
        }

        const stiffness = o.category === 'muralla' ? 54 : 26;
        const damping = o.category === 'muralla' ? 10 : 6.2;
        o.vx += (-o.ox * stiffness - o.vx * damping) * dt;
        o.vy += (-o.oy * stiffness - o.vy * damping) * dt;
        o.ox += o.vx * dt;
        o.oy += o.vy * dt;
        o.angVel *= Math.exp(-5.5 * dt);
        o.rot += (o.rotSpeed + o.angVel) * dt;
        o.pulsePhase += dt * 3.0;
        const driftX = o.driftAmp > 0 ? Math.sin(g.time * o.driftFreq + o.driftPhase) * o.driftAmp : 0;
        const driftY = o.driftAmp > 0 ? Math.cos(g.time * o.driftFreq * 0.72 + o.driftPhase) * (o.driftAmp * 0.45) : 0;
        o.x = clamp(o.baseX + driftX + o.ox, 114, ARENA_W - 114);
        o.y = clamp(o.baseY + driftY + o.oy, 260, ARENA_H - 260);
      }

      if (etapaRef.current === 'KO_ASALTO') {
        g.koTimer -= dt;
        if (g.koTimer <= 0) {
          const ganadorAsalto: 0 | 1 = g.koVictim === 1 ? 0 : 1;
          const d0 = g.danioInfligido[0];
          const d1 = g.danioInfligido[1];
          setVictoriasSerie((prev) => {
            const next: [number, number] = [
              prev[0] + (ganadorAsalto === 0 ? 1 : 0),
              prev[1] + (ganadorAsalto === 1 ? 1 : 0),
            ];
            const fin = next[0] >= 2 || next[1] >= 2;
            etapaRef.current = fin ? 'RESULTADO_FINAL' : 'RESULTADO_ASALTO';
            setEtapa(fin ? 'RESULTADO_FINAL' : 'RESULTADO_ASALTO');
            return next;
          });
          setTotalesSerie((prev) => ({
            danio0: prev.danio0 + d0,
            danio1: prev.danio1 + d1,
            obstaculosRotos: prev.obstaculosRotos + g.obstaculosRotos,
            ultimoGanador: ganadorAsalto,
            ultimoGolpeador: g.ultimoGolpeador,
            asaltoDanio0: d0,
            asaltoDanio1: d1,
          }));
          syncHud();
        }
        return;
      }

      if (etapaRef.current !== 'JUGANDO') return;

      // Alternancia cada 3s entre el Orbe Verde (Doble) y el Morado (Gigante)
      g.orbToggleTimer -= dt;
      if (g.orbToggleTimer <= 0) {
        g.orbToggleTimer = ORB_TOGGLE_INTERVAL;
        g.orbActiveSide = g.orbActiveSide === 0 ? 1 : 0;
        g.sideOrbs[0].active = g.orbActiveSide === 0;
        g.sideOrbs[1].active = g.orbActiveSide === 1;
        const activeOrb = g.sideOrbs[g.orbActiveSide];
        const col = activeOrb.side === 0 ? '#6ee7b7' : '#d8b4fe';
        spawnBurst(activeOrb.x, activeOrb.y, col, 16, 40, 170, true);
        spawnText(
          clamp(activeOrb.x, 120, ARENA_W - 120),
          activeOrb.y - 46,
          activeOrb.side === 0 ? 'VERDE · DOBLE' : 'MORADO · GIGANTE',
          col
        );
      }

      g.rafaga[0] = Math.max(0, g.rafaga[0] - dt);
      g.rafaga[1] = Math.max(0, g.rafaga[1] - dt);
      g.gemelas[0] = Math.max(0, g.gemelas[0] - dt);
      g.gemelas[1] = Math.max(0, g.gemelas[1] - dt);
      if (g.curse) {
        g.curse.tiempo -= dt;
        if (g.curse.tiempo <= 0) {
          g.curse = null;
          spawnText(ARENA_W / 2, MID_Y, 'Maldición disipada', '#cbd5e1');
        }
      }

      // Movimiento del jugador (se congela completamente mientras mantienes presionado sobre él para apuntar)
      const inv0 = g.curse?.id === 'controles_invertidos' && g.curse.afectado === 0;
      if (!g.aimLockMode) {
        const keySpd = 415;
        const moveL = inv0 ? g.keys.right : g.keys.left;
        const moveR = inv0 ? g.keys.left : g.keys.right;
        const moveU = inv0 ? g.keys.down : g.keys.up;
        const moveD = inv0 ? g.keys.up : g.keys.down;
        if (moveL) g.playerTargetX = g.playerX - keySpd * dt;
        if (moveR) g.playerTargetX = g.playerX + keySpd * dt;
        if (moveU) g.playerTargetY = g.playerY - keySpd * dt;
        if (moveD) g.playerTargetY = g.playerY + keySpd * dt;
        g.playerTargetX = clamp(g.playerTargetX, 68, ARENA_W - 68);
        g.playerTargetY = clamp(g.playerTargetY, PLAYER_MIN_Y, PLAYER_MAX_Y);
        const prevPx = g.playerX;
        const followRate = g.pointerActive ? 15 : 22;
        g.playerX += (g.playerTargetX - g.playerX) * Math.min(1, dt * followRate);
        g.playerY += (g.playerTargetY - g.playerY) * Math.min(1, dt * followRate);
        g.playerVx = (g.playerX - prevPx) / Math.max(dt, 0.001);
      } else {
        g.playerTargetX = g.playerX;
        g.playerTargetY = g.playerY;
        g.playerVx = 0;
      }

      // IA del rival: intenta INTERCEPTAR disparos fugaces para proteger su Orbe de la Vida
      const inv1 = g.curse?.id === 'controles_invertidos' && g.curse.afectado === 1;
      g.rivalStrafeTimer -= dt;
      if (g.rivalStrafeTimer <= 0) {
        g.rivalStrafeTimer = 0.85 + Math.random() * 1.05;
        g.rivalDirX = Math.random() < 0.5 ? -1 : 1;
        g.rivalDirY = (Math.random() - 0.5) * 1.0;
      }
      let guardPushX = 0;
      let guardPushY = 0;
      let nearestThreatDist = 9999;
      for (const p of g.projectiles) {
        if (p.owner === 0 && !p.special && p.vy < 0 && p.y < 360 && p.y > RIVAL_MIN_Y - 10) {
          const d = Math.hypot(p.x - g.rivalX, p.y - g.rivalY);
          if (d < nearestThreatDist) {
            nearestThreatDist = d;
            guardPushX = Math.sign(p.x - g.rivalX) * (Math.abs(p.x - g.rivalX) > 10 ? 1.25 : 0);
            guardPushY = (RIVAL_BASE_Y - g.rivalY) * 0.02;
          }
        }
      }
      const prevRx = g.rivalX;
      const rivalSpd = (165 + faseRef.current * 24) * (inv1 ? -1 : 1);
      g.rivalX += (guardPushX !== 0 ? guardPushX : g.rivalDirX * 0.82) * rivalSpd * dt;
      g.rivalY += (guardPushX !== 0 ? guardPushY : g.rivalDirY * 0.45) * rivalSpd * dt;
      if (g.rivalX < 68) {
        g.rivalX = 68;
        g.rivalDirX = 1;
      } else if (g.rivalX > ARENA_W - 68) {
        g.rivalX = ARENA_W - 68;
        g.rivalDirX = -1;
      }
      g.rivalY = clamp(g.rivalY, RIVAL_MIN_Y, RIVAL_MAX_Y);
      g.rivalVx = (g.rivalX - prevRx) / Math.max(dt, 0.001);

      g.rivalPowerCd -= dt;
      if (g.poderesGuardados[1].length > 0 && g.rivalPowerCd <= 0) {
        g.rivalPowerCd = 2.6 + Math.random() * 2.2;
        const idxShield = g.poderesGuardados[1].indexOf('escudo');
        const pickIdx =
          g.hp[1] <= 14 && idxShield >= 0
            ? idxShield
            : Math.floor(Math.random() * g.poderesGuardados[1].length);
        usarPoderGuardado(1, pickIdx);
      }

      g.fireCd[0] -= dt;
      const wantFire = autoFireRef.current || g.keys.fire || g.pointerDown;
      if (wantFire && g.fireCd[0] <= 0) {
        g.fireCd[0] = g.rafaga[0] > 0 ? SHOOT_COOLDOWN * 0.5 : SHOOT_COOLDOWN;
        fireShootingStar(0);
      }

      g.fireCd[1] -= dt;
      if (totalCharge(1) >= CARGA_MAX) {
        lanzarEspecial(1);
        g.fireCd[1] = 0.95;
      } else if (g.fireCd[1] <= 0) {
        const baseCd = Math.max(0.46, 0.72 - faseRef.current * 0.08);
        g.fireCd[1] = g.rafaga[1] > 0 ? baseCd * 0.54 : baseCd;
        fireShootingStar(1);
      }

      g.respawnTimer -= dt;
      if (g.respawnTimer <= 0) {
        g.respawnTimer = 2.9;
        const coverCount = g.obstacles.filter((o) => o.hp > 0 && o.category === 'cobertura').length;
        if (coverCount < 4) {
          g.obstacles.push(spawnCoverObstacle(g.nextObsId++, Math.floor(Math.random() * 8)));
        }
      }
      g.powerRespawnTimer -= dt;
      if (g.powerRespawnTimer <= 0) {
        g.powerRespawnTimer = 5.0;
        const activePowers = g.obstacles.filter((o) => o.hp > 0 && o.category === 'poder');
        if (activePowers.length < 3) {
          g.obstacles.push(
            spawnPowerOrb(
              g.nextObsId++,
              activePowers.length,
              activePowers.map((p) => p.powerKind!).filter(Boolean)
            )
          );
        }
      }

      // Proyectiles: rebote en bordes laterales (fugaz ×1, fuerte ∞ hasta salir arriba/abajo)
      for (let i = g.projectiles.length - 1; i >= 0; i--) {
        const p = g.projectiles[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.special) p.rot += dt * 4.5;
        p.trail.push({ x: p.x, y: p.y });
        if (p.trail.length > (p.special ? 20 : 14)) p.trail.shift();

        // Rebote en paredes laterales (¡también para la habilidad fuerte!)
        if (p.x <= p.r + 8) {
          if (p.bouncesLeft > 0) {
            p.x = p.r + 8;
            p.vx = Math.abs(p.vx);
            p.bouncesLeft -= 1;
            p.bounced = true;
            p.rot = Math.atan2(p.vy, p.vx);
            spawnBurst(
              p.x,
              p.y,
              p.special ? (p.giant ? '#d8b4fe' : colorHSoft) : '#ffffff',
              p.special ? 14 : 9,
              45,
              p.special ? 220 : 150,
              p.special
            );
            if (p.special) g.shake = Math.max(g.shake, 5);
          } else {
            spawnBurst(p.x, p.y, p.owner === 0 ? colorH : colorR, 6, 25, 100);
            g.projectiles.splice(i, 1);
            continue;
          }
        } else if (p.x >= ARENA_W - p.r - 8) {
          if (p.bouncesLeft > 0) {
            p.x = ARENA_W - p.r - 8;
            p.vx = -Math.abs(p.vx);
            p.bouncesLeft -= 1;
            p.bounced = true;
            p.rot = Math.atan2(p.vy, p.vx);
            spawnBurst(
              p.x,
              p.y,
              p.special ? (p.giant ? '#d8b4fe' : colorHSoft) : '#ffffff',
              p.special ? 14 : 9,
              45,
              p.special ? 220 : 150,
              p.special
            );
            if (p.special) g.shake = Math.max(g.shake, 5);
          } else {
            spawnBurst(p.x, p.y, p.owner === 0 ? colorH : colorR, 6, 25, 100);
            g.projectiles.splice(i, 1);
            continue;
          }
        }

        if (p.y < -95 || p.y > ARENA_H + 95) {
          g.projectiles.splice(i, 1);
          continue;
        }

        // Colisión con orbes orbitales Verde/Morado (solo disparos fugaces)
        let orbHandled = false;
        if (!p.special) {
          for (const orb of g.sideOrbs) {
            const dx = p.x - orb.x;
            const dy = p.y - orb.y;
            const rr = p.r + orb.r;
            if (dx * dx + dy * dy <= rr * rr) {
              if (p.hitIds.has(-100 - orb.side)) continue;
              p.hitIds.add(-100 - orb.side);

              if (orb.active) {
                const prevTotal = totalCharge(p.owner);
                if (prevTotal < CARGA_MAX) {
                  if (orb.side === 0) g.orbHitsVerde[p.owner] += 1;
                  else g.orbHitsMorado[p.owner] += 1;
                }
                const newTotal = totalCharge(p.owner);
                orb.hitFlash = 1;
                orb.recoil = 1;
                const orbCol = orb.side === 0 ? '#6ee7b7' : '#d8b4fe';
                spawnBurst(p.x, p.y, orbCol, 13, 45, 185, true);
                g.sparks.push({
                  x: orb.x,
                  y: orb.y,
                  target: p.owner,
                  t: 0,
                  dur: 0.42,
                  color: orbCol,
                });
                if (p.owner === 0 && newTotal === CARGA_MAX && prevTotal < CARGA_MAX) {
                  const tNow = getSpecialTrait(g.orbHitsVerde[0], g.orbHitsMorado[0]);
                  const label =
                    tNow === 'hibrido'
                      ? 'DOBLE GIGANTE'
                      : tNow === 'doble'
                        ? 'DOBLE LISTO'
                        : 'GIGANTE LISTO';
                  spawnText(g.playerX, g.playerY - 82, `¡${label}!`, orbCol, true);
                  reproducirSonido('poder_astral', sonidoRef.current);
                } else if (p.owner === 0) {
                  spawnText(
                    clamp(orb.x, 110, ARENA_W - 110),
                    orb.y - 30,
                    `+1 ${orb.side === 0 ? 'V' : 'M'} (${newTotal}/${CARGA_MAX})`,
                    orbCol
                  );
                  reproducirSonido('obstaculo_roto', sonidoRef.current);
                }
                orbHandled = true;
                break;
              } else {
                orb.hitFlash = 0.55;
                if (p.bouncesLeft > 0) {
                  const dist = Math.max(0.01, Math.hypot(dx, dy));
                  const nx = dx / dist;
                  const ny = dy / dist;
                  const dot = p.vx * nx + p.vy * ny;
                  p.vx = p.vx - 2 * dot * nx;
                  p.vy = p.vy - 2 * dot * ny;
                  p.x = orb.x + nx * (rr + 2);
                  p.y = orb.y + ny * (rr + 2);
                  p.bouncesLeft -= 1;
                  p.bounced = true;
                  p.rot = Math.atan2(p.vy, p.vx);
                  spawnBurst(p.x, p.y, '#94a3b8', 7, 30, 120);
                } else {
                  spawnBurst(p.x, p.y, '#64748b', 6, 25, 95);
                  orbHandled = true;
                  break;
                }
              }
            }
          }
          if (orbHandled) {
            g.projectiles.splice(i, 1);
            continue;
          }
        }

        // Colisión con obstáculos (habilidad fuerte los atraviesa todos)
        let consumed = false;
        for (const o of g.obstacles) {
          if (o.hp <= 0 || p.hitIds.has(o.id)) continue;
          if (o.category === 'muralla' && o.duenoMuralla === p.owner) continue;

          const dx = p.x - o.x;
          const dy = p.y - o.y;
          const rr = p.r + o.r;
          if (dx * dx + dy * dy <= rr * rr) {
            p.hitIds.add(o.id);
            o.hp = Math.max(0, o.hp - p.dmg);
            o.hitFlash = 1;

            const pMag = Math.max(1, Math.hypot(p.vx, p.vy));
            const impulse = p.special ? (p.giant ? 350 : 290) : o.category === 'muralla' ? 115 : 165;
            o.vx += (p.vx / pMag) * impulse;
            o.vy += (p.vy / pMag) * impulse;
            o.angVel += (o.x - p.x >= 0 ? 1 : -1) * (p.special ? 6.0 : 3.1);

            if (o.hp <= 0) {
              g.obstaculosRotos += 1;
              if (o.category === 'poder' && o.powerKind) {
                otorgarPoder(p.owner, o.powerKind, o.x, o.y);
              } else if (o.category === 'cobertura') {
                spawnBurst(
                  o.x,
                  o.y,
                  o.coverKind === 'planeta' ? '#a5b4fc' : o.coverKind === 'meteorito' ? '#fdba74' : '#fde047',
                  18,
                  45,
                  205,
                  true
                );
                g.coberturasRotas[p.owner] += 1;
                if (g.coberturasRotas[p.owner] >= 2) {
                  g.coberturasRotas[p.owner] = 0;
                  const pool: PowerOrbKind[] = ['cometa', 'gemelas', 'escudo', 'muralla', 'maldicion'];
                  otorgarPoder(p.owner, pool[Math.floor(Math.random() * pool.length)], o.x, o.y);
                } else if (p.owner === 0) {
                  reproducirSonido('obstaculo_roto', sonidoRef.current);
                }
              } else if (o.category === 'muralla') {
                spawnBurst(o.x, o.y, o.duenoMuralla === 0 ? colorH : colorR, 12, 35, 145);
                reproducirSonido('obstaculo_roto', sonidoRef.current);
              }
            } else {
              spawnBurst(p.x, p.y, o.category === 'poder' && o.powerKind ? POWER_META[o.powerKind].color : '#e2e8f0', 7, 30, 125);
            }

            if (!p.pierceAll) {
              consumed = true;
              break;
            }
          }
        }
        if (consumed) {
          g.projectiles.splice(i, 1);
          continue;
        }

        // === PROTECCIÓN CON EL CUERPO DEL LEGENDARIO ===
        // Frena DISPAROS FUGACES (!p.special); la HABILIDAD FUERTE (p.special) ATRAVIESA el cuerpo
        if (!p.special) {
          if (p.owner === 0) {
            const dx = p.x - g.rivalX;
            const dy = p.y - g.rivalY;
            if (dx * dx + dy * dy <= (p.r + RIVAL_BLOCK_R) * (p.r + RIVAL_BLOCK_R)) {
              g.rivalBlockFlash = 1;
              g.rivalRecoil = 0.65;
              spawnBurst(p.x, p.y, colorRSoft, 10, 40, 150);
              spawnText(g.rivalX, g.rivalY + 42, '¡Frenado!', colorRSoft);
              g.projectiles.splice(i, 1);
              continue;
            }
          } else {
            const dx = p.x - g.playerX;
            const dy = p.y - (g.playerY - 12);
            if (dx * dx + dy * dy <= (p.r + PLAYER_BLOCK_R) * (p.r + PLAYER_BLOCK_R)) {
              g.playerBlockFlash = 1;
              g.playerRecoil = 0.65;
              spawnBurst(p.x, p.y, colorHSoft, 10, 40, 150);
              spawnText(g.playerX, g.playerY - 58, '¡Frenado!', colorHSoft);
              reproducirSonido('escudo', sonidoRef.current);
              g.projectiles.splice(i, 1);
              continue;
            }
          }
        }

        // === COLISIÓN CON LOS 3 NÓDULOS DEL ORBE DE LA VIDA (SOL/LUNA DETRÁS) ===
        const victim: 0 | 1 = p.owner === 0 ? 1 : 0;
        const nodes = g.lifeNodes[victim];
        let orbHit = false;
        for (const node of nodes) {
          const dx = p.x - node.x;
          const dy = p.y - node.y;
          if (dx * dx + dy * dy <= (p.r + node.r) * (p.r + node.r)) {
            node.hitFlash = 1;
            g.projectiles.splice(i, 1);
            applyDamageToLifeOrb(victim, p.dmg, node.x, node.y, p.special, p.giant, node.isCenter);
            if (etapaRef.current !== 'JUGANDO') return;
            orbHit = true;
            break;
          }
        }
        if (orbHit) continue;

        // Impacto en el cuerpo ancho (70%) del Orbe de la Vida entre los nódulos
        const inOrbX = p.x >= LIFE_ORB_X_MIN && p.x <= LIFE_ORB_X_MAX;
        const hitRivalHull = victim === 1 && inOrbX && p.y - p.r <= 34;
        const hitPlayerHull = victim === 0 && inOrbX && p.y + p.r >= ARENA_H - 34;
        if (hitRivalHull || hitPlayerHull) {
          g.projectiles.splice(i, 1);
          applyDamageToLifeOrb(
            victim,
            p.dmg,
            clamp(p.x, LIFE_ORB_X_MIN + 24, LIFE_ORB_X_MAX - 24),
            victim === 1 ? 30 : ARENA_H - 30,
            p.special,
            p.giant,
            false
          );
          if (etapaRef.current !== 'JUGANDO') return;
        }
      }

      if (g.obstacles.length > 20) {
        g.obstacles = g.obstacles.filter((o) => o.hp > 0);
      }

      if (g.time - g.lastHudSync > 0.08) {
        g.lastHudSync = g.time;
        syncHud();
      }
    };

    const drawFourPointStar = (
      x: number,
      y: number,
      rOuter: number,
      rInner: number,
      rot: number,
      fill: string,
      glow: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.shadowColor = glow;
      ctx.shadowBlur = 22;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? rOuter : rInner;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawLifeOrb = (owner: 0 | 1) => {
      const g = gRef.current;
      const isPlayer = owner === 0;
      const esSolar = isPlayer ? esHumanoSolar : esRivalSolar;
      const flash = g.lifeOrbFlash[owner];
      const baseColor = esSolar ? '#f59e0b' : '#38bdf8';
      const softColor = esSolar ? '#fef08a' : '#bae6fd';
      const edgeY = isPlayer ? ARENA_H : 0;
      const nodes = g.lifeNodes[owner];

      ctx.save();
      // Gran cúpula astral ocupando el 70% del ancho en el borde superior/inferior
      const hullGrad = ctx.createRadialGradient(
        ARENA_W / 2,
        edgeY + (isPlayer ? 8 : -8),
        20,
        ARENA_W / 2,
        edgeY,
        LIFE_ORB_HALF_W + 18
      );
      if (flash > 0.25) {
        hullGrad.addColorStop(0, 'rgba(255,255,255,0.92)');
        hullGrad.addColorStop(0.55, esSolar ? 'rgba(251,191,36,0.72)' : 'rgba(56,189,248,0.72)');
        hullGrad.addColorStop(1, 'rgba(0,0,0,0)');
      } else if (esSolar) {
        hullGrad.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
        hullGrad.addColorStop(0.45, 'rgba(245, 158, 11, 0.56)');
        hullGrad.addColorStop(0.85, 'rgba(180, 83, 9, 0.22)');
        hullGrad.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        hullGrad.addColorStop(0, 'rgba(224, 242, 254, 0.85)');
        hullGrad.addColorStop(0.45, 'rgba(56, 189, 248, 0.56)');
        hullGrad.addColorStop(0.85, 'rgba(30, 58, 138, 0.28)');
        hullGrad.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = hullGrad;
      ctx.beginPath();
      ctx.ellipse(
        ARENA_W / 2,
        edgeY,
        LIFE_ORB_HALF_W,
        LIFE_ORB_DEPTH + 10,
        0,
        isPlayer ? Math.PI : 0,
        isPlayer ? Math.PI * 2 : Math.PI
      );
      ctx.fill();

      // Borde luminoso limpio del astro de vida
      ctx.strokeStyle = flash > 0.25 ? '#ffffff' : softColor;
      ctx.lineWidth = flash > 0.25 ? 4 : 2.6;
      ctx.shadowColor = baseColor;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.ellipse(
        ARENA_W / 2,
        edgeY,
        LIFE_ORB_HALF_W,
        LIFE_ORB_DEPTH - 2,
        0,
        isPlayer ? Math.PI : 0,
        isPlayer ? Math.PI * 2 : Math.PI
      );
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Escudo activo sobre el orbe de la vida
      if (g.escudo[owner] > 0) {
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 3.2;
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.ellipse(
          ARENA_W / 2,
          edgeY,
          LIFE_ORB_HALF_W + 10,
          LIFE_ORB_DEPTH + 10,
          0,
          isPlayer ? Math.PI : 0,
          isPlayer ? Math.PI * 2 : Math.PI
        );
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // Los 3 nódulos: 2 normales a los extremos y 1 núcleo central (+3 de daño solo de habilidad fuerte)
      for (const n of nodes) {
        const pulse = n.isCenter ? 1 + Math.sin(g.time * 4.5) * 0.08 : 1;
        ctx.save();
        ctx.translate(n.x, n.y);
        ctx.scale(pulse, pulse);

        const ng = ctx.createRadialGradient(-3, -3, 2, 0, 0, n.r);
        if (n.hitFlash > 0.2) {
          ng.addColorStop(0, '#ffffff');
          ng.addColorStop(1, n.isCenter ? '#fde047' : softColor);
        } else if (n.isCenter) {
          ng.addColorStop(0, '#fffbeb');
          ng.addColorStop(0.45, esSolar ? '#fb923c' : '#38bdf8');
          ng.addColorStop(1, esSolar ? '#9a3412' : '#1e3a8a');
        } else {
          ng.addColorStop(0, softColor);
          ng.addColorStop(0.65, baseColor);
          ng.addColorStop(1, esSolar ? '#78350f' : '#1e293b');
        }

        ctx.shadowColor = n.isCenter ? '#fef08a' : baseColor;
        ctx.shadowBlur = n.isCenter ? 20 : 12;
        ctx.fillStyle = ng;
        ctx.beginPath();
        ctx.arc(0, 0, n.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = n.isCenter ? '#fef08a' : '#ffffff';
        ctx.lineWidth = n.isCenter ? 3 : 2;
        ctx.stroke();
        ctx.shadowBlur = 0;

        if (n.isCenter) {
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, n.r + 6, g.time * 1.1, g.time * 1.1 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#090d1e';
          ctx.font = '900 12px Plus Jakarta Sans, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('+3', 0, 1);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          ctx.beginPath();
          ctx.arc(0, 0, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    };

    const drawVectorPowerGlyph = (kind: PowerOrbKind, color: string) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      if (kind === 'cometa') {
        ctx.beginPath();
        ctx.moveTo(3, -10);
        ctx.lineTo(-6, 1);
        ctx.lineTo(0, 1);
        ctx.lineTo(-3, 10);
        ctx.lineTo(6, -1);
        ctx.lineTo(0, -1);
        ctx.closePath();
        ctx.fill();
      } else if (kind === 'gemelas') {
        drawFourPointStar(-6, -2, 7.5, 2.3, 0, color, color);
        drawFourPointStar(6, 3, 6.8, 2.1, 0.35, color, color);
      } else if (kind === 'escudo') {
        ctx.beginPath();
        ctx.moveTo(0, -10);
        ctx.lineTo(9, -6);
        ctx.lineTo(7.5, 3.5);
        ctx.lineTo(0, 10.5);
        ctx.lineTo(-7.5, 3.5);
        ctx.lineTo(-9, -6);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, -6.5);
        ctx.lineTo(0, 6.5);
        ctx.stroke();
      } else if (kind === 'muralla') {
        ctx.strokeRect(-10, -7, 20, 14);
        ctx.beginPath();
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.moveTo(-3, -7);
        ctx.lineTo(-3, 0);
        ctx.moveTo(4, 0);
        ctx.lineTo(4, 7);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-6, -6);
        ctx.lineTo(6, 6);
        ctx.moveTo(6, -6);
        ctx.lineTo(-6, 6);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawSpecialOrb = (
      x: number,
      y: number,
      r: number,
      esSolar: boolean,
      giant: boolean,
      rot: number
    ) => {
      ctx.save();
      ctx.translate(x, y);

      const haloR = r * (giant ? 2.45 : 2.2);
      const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, haloR);
      if (esSolar) {
        halo.addColorStop(0, 'rgba(254, 249, 195, 0.98)');
        halo.addColorStop(0.35, giant ? 'rgba(192, 132, 252, 0.72)' : 'rgba(245, 158, 11, 0.78)');
        halo.addColorStop(0.7, giant ? 'rgba(126, 34, 206, 0.28)' : 'rgba(234, 88, 12, 0.25)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      } else {
        halo.addColorStop(0, 'rgba(240, 249, 255, 0.98)');
        halo.addColorStop(0.38, giant ? 'rgba(192, 132, 252, 0.78)' : 'rgba(56, 189, 248, 0.78)');
        halo.addColorStop(0.72, giant ? 'rgba(107, 33, 168, 0.3)' : 'rgba(99, 102, 241, 0.26)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.rotate(rot);
      if (esSolar) {
        ctx.fillStyle = giant ? '#f3e8ff' : '#fde047';
        for (let i = 0; i < 12; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 6);
          ctx.beginPath();
          ctx.moveTo(r * 0.78, -r * 0.16);
          ctx.lineTo(r * 1.56, 0);
          ctx.lineTo(r * 0.78, r * 0.16);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else {
        ctx.strokeStyle = giant ? 'rgba(233, 213, 255, 0.95)' : 'rgba(186, 230, 253, 0.92)';
        ctx.lineWidth = giant ? 3.5 : 2.6;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.44, r * 0.5, 0.35, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      const core = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
      if (esSolar) {
        core.addColorStop(0, '#fffbeb');
        core.addColorStop(0.55, '#fbbf24');
        core.addColorStop(1, giant ? '#7e22ce' : '#c2410c');
      } else {
        core.addColorStop(0, '#f8fafc');
        core.addColorStop(0.6, '#bae6fd');
        core.addColorStop(1, giant ? '#6b21a8' : '#1d4ed8');
      }
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      if (!esSolar) {
        ctx.fillStyle = 'rgba(30, 58, 138, 0.26)';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.16, r * 0.2, 0, Math.PI * 2);
        ctx.arc(r * 0.25, r * 0.22, r * 0.26, 0, Math.PI * 2);
        ctx.arc(r * 0.18, -r * 0.32, r * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawSideOrb = (orb: SideOrbState, timerLeft: number) => {
      const esVerde = orb.side === 0;
      const baseCol = esVerde ? '#10b981' : '#a855f7';
      const softCol = esVerde ? '#6ee7b7' : '#d8b4fe';
      const coreTop = esVerde ? '#ecfdf5' : '#faf5ff';
      const coreBot = esVerde ? '#065f46' : '#581c87';
      const tag = esVerde ? 'DOBLE' : 'GIGANTE';

      ctx.save();
      ctx.translate(orb.x, orb.y);
      const frac = clamp(timerLeft / ORB_TOGGLE_INTERVAL, 0, 1);
      const recoilScale = 1 + orb.recoil * 0.16;
      const pulse = orb.active ? 1 + Math.sin(orb.pulsePhase) * 0.065 : 1;
      ctx.scale(pulse * recoilScale, pulse * recoilScale);

      if (orb.active) {
        const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, orb.r + 28);
        glow.addColorStop(0, coreTop);
        glow.addColorStop(0.42, `${baseCol}99`);
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, orb.r + 28, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.arc(0, 0, orb.r + 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = orb.active ? softCol : `${baseCol}55`;
      ctx.lineWidth = orb.active ? 4.4 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, orb.r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
      ctx.stroke();

      const grad = ctx.createRadialGradient(-7, -8, 2, 0, 0, orb.r);
      if (orb.active) {
        if (orb.hitFlash > 0.2) {
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(1, softCol);
        } else {
          grad.addColorStop(0, coreTop);
          grad.addColorStop(0.55, baseCol);
          grad.addColorStop(1, coreBot);
        }
      } else {
        grad.addColorStop(0, orb.hitFlash > 0.15 ? '#cbd5e1' : '#334155');
        grad.addColorStop(1, '#0f172a');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, orb.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = orb.active ? '#ffffff' : `${baseCol}66`;
      ctx.lineWidth = orb.active ? 2.4 : 1.6;
      ctx.stroke();

      if (orb.active) {
        ctx.save();
        ctx.rotate(orb.pulsePhase * 0.55);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.arc(0, 0, orb.r - 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      ctx.fillStyle = orb.active ? '#051018' : softCol;
      ctx.font = '800 9.5px Plus Jakarta Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(orb.active ? tag : 'OFF', 0, -4);
      ctx.font = '700 10px Plus Jakarta Sans, sans-serif';
      ctx.fillText(`${Math.ceil(timerLeft)}s`, 0, 9);
      ctx.restore();
    };

    const drawObstacle = (o: Obstacle) => {
      if (o.hp <= 0) return;
      ctx.save();
      ctx.translate(o.x, o.y);

      const dmgPulse = o.hitFlash > 0 ? 1 + o.hitFlash * 0.18 : 1;
      ctx.scale(dmgPulse, dmgPulse);

      if (o.category === 'muralla') {
        ctx.rotate(o.angle ?? 0);
        const col = o.duenoMuralla === 0 ? colorH : colorR;
        const soft = o.duenoMuralla === 0 ? colorHSoft : colorRSoft;
        const hpRatio = o.hp / o.maxHp;

        ctx.shadowColor = col;
        ctx.shadowBlur = 16;
        const mg = ctx.createLinearGradient(-29, -12, 29, 12);
        mg.addColorStop(0, o.hitFlash > 0.2 ? '#ffffff' : col);
        mg.addColorStop(0.5, soft);
        mg.addColorStop(1, o.hitFlash > 0.2 ? '#ffffff' : col);
        ctx.fillStyle = mg;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-24, -12);
        ctx.lineTo(24, -12);
        ctx.lineTo(31, 0);
        ctx.lineTo(24, 12);
        ctx.lineTo(-24, 12);
        ctx.lineTo(-31, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(10, 14, 30, 0.42)';
        ctx.fillRect(-17, -5, 34, 10);
        ctx.fillStyle = soft;
        ctx.fillRect(-16, -3.5, 32 * hpRatio, 7);
        [-22, 22].forEach((dx) => {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(dx, -4);
          ctx.lineTo(dx + 4, 0);
          ctx.lineTo(dx, 4);
          ctx.lineTo(dx - 4, 0);
          ctx.closePath();
          ctx.fill();
        });
        ctx.restore();
        return;
      }

      if (o.category === 'poder' && o.powerKind) {
        const meta = POWER_META[o.powerKind];
        const pulse = 1 + Math.sin(o.pulsePhase) * 0.065;
        ctx.scale(pulse, pulse);
        const hpRatio = clamp(o.hp / o.maxHp, 0, 1);

        const aura = ctx.createRadialGradient(0, 0, 6, 0, 0, o.r + 18);
        aura.addColorStop(0, `${meta.color}44`);
        aura.addColorStop(0.6, `${meta.glow}22`);
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 18, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.rotate(o.rot * 0.7);
        ctx.strokeStyle = `${meta.color}aa`;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        ctx.save();
        ctx.shadowColor = meta.glow;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const px = Math.cos(a) * o.r;
          const py = Math.sin(a) * o.r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        const bgGrad = ctx.createLinearGradient(-o.r, -o.r, o.r, o.r);
        bgGrad.addColorStop(0, o.hitFlash > 0.25 ? '#ffffff' : meta.bg);
        bgGrad.addColorStop(0.55, '#0b1024');
        bgGrad.addColorStop(1, meta.bg);
        ctx.fillStyle = bgGrad;
        ctx.fill();
        ctx.strokeStyle = o.hitFlash > 0.25 ? '#ffffff' : meta.color;
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();

        ctx.strokeStyle = `${meta.color}66`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const px = Math.cos(a) * (o.r - 7);
          const py = Math.sin(a) * (o.r - 7);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();

        drawVectorPowerGlyph(o.powerKind, o.hitFlash > 0.25 ? '#ffffff' : meta.color);

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = meta.color;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 4, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpRatio);
        ctx.stroke();

        ctx.fillStyle = 'rgba(248, 250, 252, 0.94)';
        ctx.font = '800 9px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(meta.label.toUpperCase(), 0, o.r + 17);
        ctx.restore();
        return;
      }

      const hpRatio = o.hp / o.maxHp;
      if (o.coverKind === 'estrella') {
        ctx.rotate(o.rot);
        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, o.r + 18);
        halo.addColorStop(0, '#fffbeb');
        halo.addColorStop(0.45, 'rgba(253, 224, 71, 0.7)');
        halo.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, o.r + 18, 0, Math.PI * 2);
        ctx.fill();

        drawFourPointStar(0, 0, o.r * 0.86, o.r * 0.34, Math.PI / 4, '#f59e0b', '#f59e0b');
        drawFourPointStar(
          0,
          0,
          o.r * 1.12,
          o.r * 0.32,
          0,
          o.hitFlash > 0.25 ? '#ffffff' : '#fef08a',
          '#fbbf24'
        );

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, o.r * 0.26, 0, Math.PI * 2);
        ctx.fill();
      } else if (o.coverKind === 'meteorito') {
        ctx.rotate(o.rot);
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 16;

        const bodyPath = new Path2D();
        bodyPath.moveTo(-o.r * 0.94, -o.r * 0.16);
        bodyPath.lineTo(-o.r * 0.56, -o.r * 0.78);
        bodyPath.lineTo(o.r * 0.18, -o.r * 0.96);
        bodyPath.lineTo(o.r * 0.82, -o.r * 0.54);
        bodyPath.lineTo(o.r * 0.98, o.r * 0.18);
        bodyPath.lineTo(o.r * 0.52, o.r * 0.88);
        bodyPath.lineTo(-o.r * 0.38, o.r * 0.94);
        bodyPath.lineTo(-o.r * 0.88, o.r * 0.52);
        bodyPath.closePath();

        const rockGrad = ctx.createLinearGradient(-o.r, -o.r, o.r, o.r);
        rockGrad.addColorStop(0, o.hitFlash > 0.25 ? '#ffffff' : '#a16207');
        rockGrad.addColorStop(0.42, o.hitFlash > 0.25 ? '#fef3c7' : '#57534e');
        rockGrad.addColorStop(1, '#292524');
        ctx.fillStyle = rockGrad;
        ctx.fill(bodyPath);
        ctx.strokeStyle = '#fdba74';
        ctx.lineWidth = 1.9;
        ctx.stroke(bodyPath);

        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(28, 25, 23, 0.72)';
        ctx.beginPath();
        ctx.arc(-o.r * 0.28, -o.r * 0.22, o.r * 0.24, 0, Math.PI * 2);
        ctx.arc(o.r * 0.34, o.r * 0.24, o.r * 0.18, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(251, 146, 60, 0.82)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-o.r * 0.55, o.r * 0.18);
        ctx.lineTo(-o.r * 0.1, o.r * 0.08);
        ctx.lineTo(o.r * 0.22, -o.r * 0.38);
        ctx.stroke();

        ctx.fillStyle = '#d6d3d1';
        ctx.beginPath();
        ctx.arc(o.r * 1.18, -o.r * 0.32, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.rotate(-0.28);
        ctx.strokeStyle = 'rgba(199, 210, 254, 0.55)';
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, o.r * 1.56, o.r * 0.42, 0, Math.PI, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.beginPath();
        ctx.arc(0, 0, o.r * 0.88, 0, Math.PI * 2);
        ctx.clip();
        const pg = ctx.createRadialGradient(-o.r * 0.35, -o.r * 0.35, 3, 0, 0, o.r * 0.95);
        pg.addColorStop(0, o.hitFlash > 0.25 ? '#ffffff' : '#c7d2fe');
        pg.addColorStop(0.5, '#6366f1');
        pg.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = pg;
        ctx.fillRect(-o.r, -o.r, o.r * 2, o.r * 2);

        ctx.fillStyle = 'rgba(224, 231, 255, 0.24)';
        ctx.fillRect(-o.r, -o.r * 0.32, o.r * 2, o.r * 0.16);
        ctx.fillStyle = 'rgba(49, 46, 129, 0.42)';
        ctx.fillRect(-o.r, o.r * 0.08, o.r * 2, o.r * 0.2);
        ctx.restore();

        ctx.strokeStyle = 'rgba(224, 231, 255, 0.9)';
        ctx.lineWidth = 3.8;
        ctx.beginPath();
        ctx.ellipse(0, 0, o.r * 1.56, o.r * 0.42, 0, 0, Math.PI);
        ctx.stroke();

        const ma = o.rot * 1.4;
        ctx.fillStyle = '#e0e7ff';
        ctx.beginPath();
        ctx.arc(Math.cos(ma) * o.r * 1.24, Math.sin(ma) * o.r * 0.48, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }

      if (hpRatio < 1) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = hpRatio < 0.5 ? 2.1 : 1.4;
        ctx.beginPath();
        ctx.moveTo(-7, -8);
        ctx.lineTo(1, -1);
        ctx.lineTo(-4, 7);
        if (hpRatio < 0.5) {
          ctx.moveTo(1, -1);
          ctx.lineTo(9, 4);
        }
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawImpactEffect = (imp: ImpactEffect) => {
      const p = clamp(imp.t / imp.dur, 0, 1);
      const easeOut = 1 - Math.pow(1 - p, 3);
      const mult = imp.critical ? 1.55 : imp.giant ? 1.38 : 1;
      ctx.save();
      ctx.translate(imp.x, imp.y);

      if (imp.isSpecial) {
        const coreR = (14 + easeOut * 124) * mult;
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, coreR);
        g.addColorStop(0, `rgba(255,255,255,${(1 - p) * 0.96})`);
        g.addColorStop(0.35, imp.soft);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalAlpha = 1 - p * 0.88;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, coreR, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = imp.soft;
        ctx.lineWidth = (1 - p) * 11 + 1;
        ctx.beginPath();
        ctx.arc(0, 0, (20 + easeOut * 130) * mult, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = (1 - p) * 5.5 + 0.8;
        ctx.beginPath();
        ctx.arc(0, 0, (10 + easeOut * 92) * mult, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(p * 0.72);
        ctx.fillStyle = imp.critical ? '#fef08a' : '#fffbeb';
        ctx.globalAlpha = (1 - p) * 0.88;
        for (let i = 0; i < 12; i++) {
          ctx.save();
          ctx.rotate((i * Math.PI) / 6);
          ctx.beginPath();
          ctx.moveTo(22 + easeOut * 20, -4.5 * (1 - p));
          ctx.lineTo((58 + easeOut * 98) * mult, 0);
          ctx.lineTo(22 + easeOut * 20, 4.5 * (1 - p));
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      } else {
        ctx.globalAlpha = 1 - p;
        ctx.strokeStyle = imp.soft;
        ctx.lineWidth = 3 * (1 - p);
        ctx.beginPath();
        ctx.arc(0, 0, 10 + easeOut * 34, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    };

    const render = () => {
      const g = gRef.current;
      ctx.save();
      if (g.shake > 0.4) {
        ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
      }

      if (bgImgRef.current) {
        ctx.drawImage(bgImgRef.current, 0, 0, ARENA_W, ARENA_H);
        const veil = ctx.createLinearGradient(0, 0, 0, ARENA_H);
        veil.addColorStop(0, 'rgba(6, 10, 28, 0.38)');
        veil.addColorStop(0.5, 'rgba(10, 14, 34, 0.2)');
        veil.addColorStop(1, 'rgba(6, 9, 22, 0.44)');
        ctx.fillStyle = veil;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, ARENA_H);
        bg.addColorStop(0, '#090e26');
        bg.addColorStop(0.5, '#13163b');
        bg.addColorStop(1, '#070a19');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      }

      for (const s of g.bgStars) {
        const tw = 0.45 + 0.55 * Math.sin(g.time * (1.2 + s.layer * 0.5) + s.tw);
        ctx.fillStyle = `rgba(226, 232, 240, ${tw * 0.72})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const m of g.bgMeteors) {
        const a = m.life / m.maxLife;
        ctx.strokeStyle = m.color;
        ctx.globalAlpha = a * 0.5;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        const mag = Math.hypot(m.vx, m.vy) || 1;
        ctx.lineTo(m.x - (m.vx / mag) * m.len, m.y - (m.vy / mag) * m.len);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Rieles reflectores + órbita elíptica aplastada de los orbes Verde/Morado + zonas de movimiento
      ctx.save();
      ctx.strokeStyle = `${colorH}44`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(6, 36);
      ctx.lineTo(6, ARENA_H - 36);
      ctx.moveTo(ARENA_W - 6, 36);
      ctx.lineTo(ARENA_W - 6, ARENA_H - 36);
      ctx.stroke();

      // Óvalo aplastado de órbita
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 9]);
      ctx.beginPath();
      ctx.ellipse(ARENA_W / 2, MID_Y, ORB_ORBIT_RX, ORB_ORBIT_RY, 0, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = `${colorR}0d`;
      ctx.fillRect(10, RIVAL_MIN_Y - 26, ARENA_W - 20, RIVAL_MAX_Y - RIVAL_MIN_Y + 42);
      ctx.fillStyle = `${colorH}0d`;
      ctx.fillRect(10, PLAYER_MIN_Y - 16, ARENA_W - 20, PLAYER_MAX_Y - PLAYER_MIN_Y + 44);

      ctx.strokeStyle = `${colorRSoft}33`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(16, RIVAL_MAX_Y + 14);
      ctx.lineTo(ARENA_W - 16, RIVAL_MAX_Y + 14);
      ctx.stroke();

      ctx.strokeStyle = `${colorHSoft}3a`;
      ctx.beginPath();
      ctx.moveTo(16, PLAYER_MIN_Y - 14);
      ctx.lineTo(ARENA_W - 16, PLAYER_MIN_Y - 14);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 1. ORBES DE LA VIDA (Sol / Luna gigantes ocupando 70% de los extremos superior/inferior con 3 nódulos)
      drawLifeOrb(1);
      drawLifeOrb(0);

      // 2. Obstáculos y bloques móviles de poder
      for (const o of g.obstacles) drawObstacle(o);

      // 3. Orbes orbitales Verde (Doble) y Morado (Gigante)
      for (const orb of g.sideOrbs) drawSideOrb(orb, g.orbToggleTimer);

      // 4. Línea de puntería amplia con vista previa de rebote lateral
      if (etapaRef.current === 'JUGANDO') {
        const aimAng = computeAimAngle(0);
        const sx = g.playerX;
        const sy = g.playerY - 44;
        const dx = Math.sin(aimAng);
        const dy = -Math.cos(aimAng);
        const segLen = 360;
        let hitX = sx + dx * segLen;
        let hitY = sy + dy * segLen;
        let bounced = false;
        let remLen = 0;

        if (dx < -0.001) {
          const tWall = (14 - sx) / dx;
          if (tWall > 0 && tWall < segLen) {
            hitX = 14;
            hitY = sy + dy * tWall;
            remLen = segLen - tWall;
            bounced = true;
          }
        } else if (dx > 0.001) {
          const tWall = (ARENA_W - 14 - sx) / dx;
          if (tWall > 0 && tWall < segLen) {
            hitX = ARENA_W - 14;
            hitY = sy + dy * tWall;
            remLen = segLen - tWall;
            bounced = true;
          }
        }

        ctx.save();
        const lg = ctx.createLinearGradient(sx, sy, hitX, hitY);
        lg.addColorStop(0, g.aimLockMode ? '#ffffff' : `${colorHSoft}c8`);
        lg.addColorStop(1, bounced ? `${colorHSoft}78` : `${colorHSoft}00`);
        ctx.strokeStyle = lg;
        ctx.lineWidth = g.aimLockMode || totalCharge(0) >= CARGA_MAX ? 3.2 : 2.0;
        ctx.setLineDash([7, 8]);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(hitX, hitY);
        ctx.stroke();

        if (bounced && remLen > 12) {
          const ex = hitX - dx * remLen * 0.85;
          const ey = hitY + dy * remLen * 0.85;
          const lg2 = ctx.createLinearGradient(hitX, hitY, ex, ey);
          lg2.addColorStop(0, `${colorHSoft}99`);
          lg2.addColorStop(1, `${colorHSoft}00`);
          ctx.strokeStyle = lg2;
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(hitX, hitY);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 5. Proyectiles (fugaces más brillantes, rápidos y grandes + Gran Sol / Gran Luna)
      for (const p of g.projectiles) {
        const esSolar = p.owner === 0 ? esHumanoSolar : esRivalSolar;
        const col = p.bounced ? '#ffffff' : p.owner === 0 ? colorH : colorR;
        const soft = p.owner === 0 ? colorHSoft : colorRSoft;

        if (p.trail.length > 1) {
          for (let j = 1; j < p.trail.length; j++) {
            const frac = j / p.trail.length;
            ctx.strokeStyle = p.special ? (p.giant ? '#d8b4fe' : esSolar ? '#fde047' : '#bae6fd') : col;
            ctx.globalAlpha = frac * (p.special ? 0.72 : p.bounced ? 0.92 : 0.82);
            ctx.lineWidth = p.special ? p.r * 1.15 * frac : (p.bounced ? 6.6 : 5.6) * frac;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(p.trail[j - 1].x, p.trail[j - 1].y);
            ctx.lineTo(p.trail[j].x, p.trail[j].y);
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }

        if (p.special) {
          drawSpecialOrb(p.x, p.y, p.r, esSolar, p.giant, p.rot);
        } else {
          // Halo brillante extra alrededor de la estrella fugaz
          const glowR = p.bounced ? 22 : 18;
          const sg = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, glowR);
          sg.addColorStop(0, 'rgba(255,255,255,0.95)');
          sg.addColorStop(0.45, `${col}bb`);
          sg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
          ctx.fill();

          drawFourPointStar(
            p.x,
            p.y,
            p.bounced ? 15.5 : 13.5,
            p.bounced ? 5.8 : 5.0,
            p.rot,
            '#ffffff',
            col
          );
        }
      }

      // 6. Chispas de energía
      for (const sp of g.sparks) {
        const t = Math.min(1, sp.t / sp.dur);
        const ease = 1 - (1 - t) * (1 - t);
        const tx = sp.target === 0 ? g.playerX : g.rivalX;
        const ty = sp.target === 0 ? g.playerY - 10 : g.rivalY + 10;
        const x = sp.x + (tx - sp.x) * ease;
        const y = sp.y + (ty - sp.y) * ease - Math.sin(t * Math.PI) * 38;
        ctx.save();
        ctx.shadowColor = sp.color;
        ctx.shadowBlur = 16;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(x, y, 6.2 * (1 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 7. Rival (mismo arte 2D alado, espejo horizontal y erguido)
      {
        const rx = g.rivalX;
        const bob = Math.sin(g.time * 3.1 + 1.2) * 3.2;
        const ry = g.rivalY + bob - g.rivalRecoil * 7;
        const tilt = clamp(g.rivalVx * 0.0005, -0.15, 0.15);
        const rCharge = totalCharge(1);
        const rReady = rCharge >= CARGA_MAX;

        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(tilt);

        const rAuraR = rReady ? 84 + Math.sin(g.time * 9) * 8 : 54 + rCharge * 2.8;
        const rAura = ctx.createRadialGradient(0, 0, 10, 0, 0, rAuraR);
        rAura.addColorStop(
          0,
          g.rivalBlockFlash > 0.2
            ? 'rgba(255,255,255,0.85)'
            : rReady
              ? `${colorRSoft}99`
              : `${colorR}44`
        );
        rAura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rAura;
        ctx.beginPath();
        ctx.arc(0, 0, rAuraR, 0, Math.PI * 2);
        ctx.fill();

        if (rCharge > 0) {
          ctx.strokeStyle = `${colorRSoft}cc`;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(0, 2, 46, -Math.PI / 2, -Math.PI / 2 + (rCharge / CARGA_MAX) * Math.PI * 2);
          ctx.stroke();
        }

        if (rivalImgRef.current) {
          const drawSize = 132;
          ctx.save();
          ctx.scale(-1, 1);
          ctx.globalCompositeOperation = 'screen';
          ctx.drawImage(rivalImgRef.current, -drawSize / 2, -drawSize * 0.5, drawSize, drawSize);
          ctx.restore();
        } else {
          ctx.fillStyle = colorR;
          ctx.beginPath();
          ctx.arc(0, 0, 28, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 8. Jugador (anillo de bloqueo visible cuando se mantiene presionado sobre él para apuntar)
      {
        const px = g.playerX;
        const bob = Math.sin(g.time * 3.4) * 3;
        const py = g.playerY + bob + g.playerRecoil * 7;
        const tilt = clamp(g.playerVx * 0.00055, -0.18, 0.18);
        const pCharge = totalCharge(0);
        const readyGlow = pCharge >= CARGA_MAX;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(tilt);

        const auraR = readyGlow ? 88 + Math.sin(g.time * 9) * 8 : 56 + pCharge * 3;
        const aura = ctx.createRadialGradient(0, -14, 12, 0, -14, auraR);
        aura.addColorStop(
          0,
          g.playerBlockFlash > 0.2
            ? 'rgba(255,255,255,0.85)'
            : readyGlow
              ? `${colorHSoft}99`
              : `${colorH}44`
        );
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -14, auraR, 0, Math.PI * 2);
        ctx.fill();

        if (g.aimLockMode) {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.8;
          ctx.setLineDash([7, 6]);
          ctx.beginPath();
          ctx.arc(0, -12, 58, g.time * 2, g.time * 2 + Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        if (playerImgRef.current) {
          const drawSize = 142;
          ctx.globalCompositeOperation = 'screen';
          ctx.drawImage(playerImgRef.current, -drawSize / 2, -drawSize * 0.62, drawSize, drawSize);
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.fillStyle = colorH;
          ctx.beginPath();
          ctx.arc(0, -12, 28, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 9. Impactos cinematográficos
      for (const imp of g.impacts) drawImpactEffect(imp);

      // 10. Partículas & textos
      for (const p of g.particles) {
        const a = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = a;
        if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3 * a;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      for (const t of g.texts) {
        const a = Math.min(1, (t.life / t.maxLife) * 1.65);
        ctx.globalAlpha = a;
        ctx.font = t.huge
          ? '700 22px Cinzel, serif'
          : t.big
            ? '700 16px Cinzel, serif'
            : '700 11.5px Plus Jakarta Sans, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#050814';
        ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.globalAlpha = 1;

      if (g.curse?.id === 'niebla_eclipse') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.fillRect(0, 225, ARENA_W, ARENA_H - 450);
      }

      if (g.flashAlpha > 0.01) {
        ctx.fillStyle = g.flashColor;
        ctx.globalAlpha = g.flashAlpha;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      update(dt);
      render();
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [colorH, colorHSoft, colorR, colorRSoft, esHumanoSolar, esRivalSolar, hpMax, nombreEspecialH]);

  const toArenaCoords = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * ARENA_W,
      y: ((clientY - rect.top) / rect.height) * ARENA_H,
    };
  };

  // Pointer: mantener presionado sobre el personaje lo congela para apuntar en cualquier ángulo hasta soltar
  const updatePointerMove = (clientX: number, clientY: number) => {
    const pos = toArenaCoords(clientX, clientY);
    if (!pos) return;
    const { x, y } = pos;
    const g = gRef.current;
    const inv = g.curse?.id === 'controles_invertidos' && g.curse.afectado === 0;

    g.aimX = clamp(x, 6, ARENA_W - 6);
    g.aimY = clamp(y, 14, g.playerY - 6);

    if (g.aimLockMode) {
      // Bloqueado sobre el personaje: solo actualiza puntería hasta soltar
      return;
    }

    if (g.pointerDown && y >= PLAYER_MIN_Y - 16) {
      g.pointerActive = true;
      g.playerTargetX = clamp(inv ? ARENA_W - x : x, 68, ARENA_W - 68);
      g.playerTargetY = clamp(inv ? PLAYER_MIN_Y + (PLAYER_MAX_Y - y) : y, PLAYER_MIN_Y, PLAYER_MAX_Y);
    }
  };

  const especialListo = hud.carga0 >= CARGA_MAX;
  const traitActual = getSpecialTrait(hud.verde0, hud.morado0);
  const labelEspecialListo =
    traitActual === 'hibrido'
      ? `${nombreEspecialH} ×2 Gig.`
      : traitActual === 'doble'
        ? `${nombreEspecialH} ×2`
        : `${nombreEspecialH} Gig.`;
  const ganadorFinal: 0 | 1 = victoriasSerie[0] >= 2 ? 0 : 1;

  const finalizarSerie = () => {
    onFinalizar({
      golpesHumano: totalesSerie.danio0,
      golpesRival: totalesSerie.danio1,
      ultimoGolpeador: totalesSerie.ultimoGolpeador,
      obstaculosRotos: totalesSerie.obstaculosRotos,
      vidaAstroMax,
      ganadorSerie: ganadorFinal,
      victoriasSerie,
    });
  };

  const renderSegmentedHp = (hp: number, esSolar: boolean) => {
    const pct = clamp((hp / hpMax) * 100, 0, 100);
    return (
      <div className="relative h-3 rounded-md bg-[#050814] border border-white/25 overflow-hidden shadow-inner">
        <div
          className={`h-full transition-[width] duration-150 ${
            esSolar
              ? 'bg-gradient-to-r from-orange-600 via-amber-400 to-yellow-200'
              : 'bg-gradient-to-r from-indigo-600 via-sky-400 to-cyan-200'
          }`}
          style={{ width: `${pct}%` }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-white/30 via-transparent to-black/25 pointer-events-none" />
        <div className="absolute inset-0 flex pointer-events-none">
          {[0, 1, 2, 3, 4, 5].map((grp) => (
            <span key={grp} className="flex-1 border-r border-black/55 last:border-r-0" />
          ))}
        </div>
      </div>
    );
  };

  const verdePct = (hud.verde0 / CARGA_MAX) * 100;
  const moradoPct = (hud.morado0 / CARGA_MAX) * 100;

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#040712]/95 backdrop-blur-sm p-1 sm:p-2 overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Batalla Astral"
    >
      <div className="relative flex flex-col w-full max-w-[680px] h-full max-h-[97dvh] rounded-2xl border border-[#e2c680]/30 bg-gradient-to-b from-[#0b122b] via-[#070b1a] to-[#0a1026] shadow-[0_28px_80px_rgba(0,0,0,0.88)] overflow-hidden">
        <header className="shrink-0 flex items-center justify-between gap-2 px-3 py-2 border-b border-white/12 bg-[#0a1026]/95">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <img
              src={RETRATO_RIVAL[rival.lider]}
              alt={rival.lider}
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border-2 shrink-0 shadow-md"
              style={{ borderColor: colorRSoft }}
            />
            <div className="min-w-0 flex-1 max-w-[168px]">
              <div className="flex items-center justify-between text-[11px] font-bold leading-none mb-1">
                <span className="truncate" style={{ color: colorRSoft }}>
                  {rival.lider}
                </span>
                <span className="tabular-nums text-white/90 text-[10.5px]">
                  {hud.hp1}/{hpMax}
                </span>
              </div>
              {renderSegmentedHp(hud.hp1, esRivalSolar)}
            </div>
          </div>

          <div className="shrink-0 text-center px-3 py-1 rounded-xl border border-[#e2c680]/30 bg-white/[0.04]">
            <div className="text-[9px] uppercase tracking-[0.14em] text-[#e2c680]/80 leading-none">
              Asalto {numeroAsalto} · Bo3
            </div>
            <div className="text-sm font-bold tabular-nums text-white leading-tight mt-0.5">
              <span style={{ color: colorHSoft }}>{victoriasSerie[0]}</span>
              <span className="mx-1.5 text-white/35">-</span>
              <span style={{ color: colorRSoft }}>{victoriasSerie[1]}</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setAutoDisparo((v) => !v)}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[10.5px] font-semibold transition-colors cursor-pointer ${
                autoDisparo
                  ? 'border-amber-300/70 bg-amber-400/20 text-amber-100'
                  : 'border-white/20 bg-white/5 text-white/75 hover:bg-white/10'
              }`}
              title="Activar o pausar el disparo automático"
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{autoDisparo ? 'Auto' : 'Manual'}</span>
            </button>
          </div>
        </header>

        {hud.curse && etapa === 'JUGANDO' && (
          <div className="shrink-0 px-3 py-1 bg-rose-950/90 border-b border-rose-400/45 text-center text-[11px] font-semibold text-rose-200 flex items-center justify-center gap-1.5">
            <Skull className="w-3.5 h-3.5" />
            <span>
              {CURSE_LABELS[hud.curse.id]} ·{' '}
              {hud.curse.afectado === 0 ? '¡Te afecta!' : `Afecta a ${rival.lider}`} (
              {hud.curse.tiempo.toFixed(1)}s)
            </span>
          </div>
        )}

        <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#040611] overflow-hidden">
          <canvas
            ref={canvasRef}
            className="h-full w-auto max-w-full aspect-[640/920] touch-none select-none cursor-crosshair"
            onPointerDown={(e) => {
              if (e.button === 2) {
                e.preventDefault();
                lanzarEspecial(0);
                return;
              }
              const pos = toArenaCoords(e.clientX, e.clientY);
              if (!pos) return;
              const g = gRef.current;
              g.pointerDown = true;
              g.fireCd[0] = Math.min(g.fireCd[0], 0);
              const distPlayer = Math.hypot(pos.x - g.playerX, pos.y - (g.playerY - 12));
              if (distPlayer <= PLAYER_LOCK_GRAB_R) {
                // Mantener presionado sobre el personaje lo deja quieto para apuntar libremente
                g.aimLockMode = true;
              } else {
                g.aimLockMode = false;
                updatePointerMove(e.clientX, e.clientY);
              }
            }}
            onPointerMove={(e) => updatePointerMove(e.clientX, e.clientY)}
            onPointerUp={() => {
              gRef.current.pointerDown = false;
              gRef.current.aimLockMode = false;
            }}
            onPointerLeave={() => {
              gRef.current.pointerDown = false;
              gRef.current.aimLockMode = false;
            }}
            onPointerCancel={() => {
              gRef.current.pointerDown = false;
              gRef.current.aimLockMode = false;
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              lanzarEspecial(0);
            }}
          />

          {etapa === 'INTRO' && (
            <div className="absolute inset-0 bg-[#050817]/76 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="w-full max-w-[432px] rounded-2xl border border-[#e2c680]/35 bg-[#0c132c]/96 p-5 text-center shadow-2xl">
                <div className="inline-flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.16em] font-semibold text-amber-200/90">
                  {esHumanoSolar ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                  Batalla Astral · 30 PV · Bo3
                </div>
                <h2 className="mt-1 font-display text-2xl font-bold text-white">
                  {humano.lider} vs {rival.lider}
                </h2>
                <div className="mt-3 space-y-2 text-left text-[12px] text-white/85 bg-white/[0.04] rounded-xl p-3.5 border border-white/10">
                  <div className="flex items-start gap-2.5">
                    <Shield className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
                    <span>
                      <strong>Orbe de la Vida (3 nódulos):</strong> el daño lo recibe el Sol/Luna detrás
                      de cada legendario. Protege los disparos fugaces con tu cuerpo; la habilidad fuerte{' '}
                      <strong>atraviesa</strong> y hace <strong>+3 de daño</strong> en el nódulo central.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    {esHumanoSolar ? (
                      <Sun className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                    ) : (
                      <Moon className="w-4 h-4 text-purple-300 shrink-0 mt-0.5" />
                    )}
                    <span>
                      <strong>Orbes en órbita (3s):</strong> el{' '}
                      <span className="text-emerald-300 font-semibold">verde</span> vuelve el ataque{' '}
                      <strong>doble</strong> y el{' '}
                      <span className="text-purple-300 font-semibold">morado</span> lo hace{' '}
                      <strong>más grande</strong>; ambos rebotan hasta salir de pantalla.
                    </span>
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Star className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                    <span>
                      <strong>Apuntado fijo:</strong> mantén pulsado sobre tu legendario para quedarte
                      quieto y apuntar en cualquier ángulo hasta soltar.
                    </span>
                  </div>
                </div>
                <p className="mt-2.5 text-[11px] text-white/65">
                  Arrastra en tu franja inferior o usa WASD/flechas para cubrir · Poderes manuales con 1, 2, 3 · E o clic derecho para {nombreEspecialH}
                </p>
                <button
                  type="button"
                  onClick={() => iniciarAsalto(1)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm text-[#080d1e] bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 hover:brightness-110 transition cursor-pointer shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Comenzar duelo
                </button>
              </div>
            </div>
          )}

          {etapa === 'RESULTADO_ASALTO' && (
            <div className="absolute inset-0 bg-[#050817]/74 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="w-full max-w-[340px] rounded-2xl border border-[#e2c680]/35 bg-[#0c132c]/95 p-5 text-center shadow-2xl">
                <p className="text-[11px] uppercase tracking-[0.14em] text-white/65">
                  Fin del asalto {numeroAsalto}
                </p>
                <h3
                  className="mt-1 font-display text-2xl font-bold"
                  style={{ color: totalesSerie.ultimoGanador === 0 ? colorHSoft : colorRSoft }}
                >
                  {totalesSerie.ultimoGanador === 0 ? `¡Gana ${humano.lider}!` : `Gana ${rival.lider}`}
                </h3>
                <p className="mt-2 text-xs text-white/80 tabular-nums">
                  Daño del asalto: {totalesSerie.asaltoDanio0} vs {totalesSerie.asaltoDanio1} · Serie{' '}
                  <strong>
                    {victoriasSerie[0]} - {victoriasSerie[1]}
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={() => iniciarAsalto(numeroAsalto + 1)}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-bold text-sm text-[#080d1e] bg-gradient-to-r from-amber-300 to-sky-300 hover:brightness-110 transition cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Siguiente asalto
                </button>
              </div>
            </div>
          )}

          {etapa === 'RESULTADO_FINAL' && (
            <div className="absolute inset-0 bg-[#050817]/78 backdrop-blur-[2px] flex items-center justify-center p-4">
              <div className="w-full max-w-[360px] rounded-2xl border border-[#e2c680]/40 bg-[#0c132c]/95 p-5 text-center shadow-2xl">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/65">
                  Serie finalizada ({victoriasSerie[0]} - {victoriasSerie[1]})
                </p>
                <h3
                  className="mt-1 font-display text-2xl font-bold"
                  style={{ color: ganadorFinal === 0 ? colorHSoft : colorRSoft }}
                >
                  {ganadorFinal === 0 ? `¡Victoria de ${humano.lider}!` : `Victoria de ${rival.lider}`}
                </h3>
                <p className="mt-2 text-[13px] text-white/85">
                  Inflige{' '}
                  <strong className="tabular-nums text-amber-300">
                    {danioCastilloPotencial(ganadorFinal)} de daño directo
                  </strong>{' '}
                  al castillo de {ganadorFinal === 0 ? rival.nombre : humano.nombre}.
                </p>
                <button
                  type="button"
                  onClick={finalizarSerie}
                  className="mt-4 w-full px-4 py-2.5 rounded-xl font-bold text-sm text-[#080d1e] bg-gradient-to-r from-amber-300 via-yellow-200 to-amber-300 hover:brightness-110 transition cursor-pointer"
                >
                  Volver al tablero
                </button>
              </div>
            </div>
          )}
        </div>

        <footer className="shrink-0 px-3 py-2 border-t border-white/12 bg-[#0a1026]/98 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between text-[11px] font-bold leading-none mb-1">
                <span className="truncate" style={{ color: colorHSoft }}>
                  {humano.lider}
                </span>
                <span className="tabular-nums text-white/90 text-[10.5px]">
                  {hud.hp0}/{hpMax}
                  {hud.escudo0 > 0 && (
                    <span className="ml-1.5 text-emerald-300 font-extrabold">
                      +{hud.escudo0} esc.
                    </span>
                  )}
                </span>
              </div>
              {renderSegmentedHp(hud.hp0, esHumanoSolar)}
            </div>

            <button
              type="button"
              disabled={!especialListo || etapa !== 'JUGANDO'}
              onClick={() => lanzarEspecial(0)}
              className={`shrink-0 flex flex-col items-center justify-center min-w-[166px] px-3 py-1.5 rounded-xl border text-[11px] font-extrabold transition-all ${
                especialListo && etapa === 'JUGANDO'
                  ? traitActual === 'doble'
                    ? 'border-emerald-200 bg-gradient-to-r from-emerald-500 to-teal-400 text-[#041612] shadow-[0_0_22px_rgba(16,185,129,0.65)] animate-pulse cursor-pointer'
                    : traitActual === 'gigante'
                      ? 'border-purple-200 bg-gradient-to-r from-purple-500 to-fuchsia-500 text-white shadow-[0_0_22px_rgba(168,85,247,0.65)] animate-pulse cursor-pointer'
                      : 'border-amber-200 bg-gradient-to-r from-emerald-400 via-amber-300 to-purple-400 text-[#090d1e] shadow-[0_0_24px_rgba(251,191,36,0.65)] animate-pulse cursor-pointer'
                  : 'border-white/15 bg-white/[0.04] text-white/80 cursor-not-allowed'
              }`}
            >
              <span className="flex items-center gap-1 leading-none">
                {esHumanoSolar ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {especialListo
                  ? `${labelEspecialListo} (-5) · E`
                  : `${hud.carga0}/${CARGA_MAX} · V${hud.verde0} / M${hud.morado0}`}
              </span>
              {!especialListo && (
                <span className="mt-1 w-full h-1.5 rounded-full bg-white/10 overflow-hidden flex">
                  <span
                    className="h-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-[width] duration-150"
                    style={{ width: `${verdePct}%` }}
                  />
                  <span
                    className="h-full bg-gradient-to-r from-purple-500 to-fuchsia-300 transition-[width] duration-150"
                    style={{ width: `${moradoPct}%` }}
                  />
                </span>
              )}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 min-h-[28px]">
            <div className="flex items-center gap-1.5 flex-wrap">
              {[0, 1, 2].map((slotIdx) => {
                const power = hud.poderes0[slotIdx];
                if (!power) {
                  return (
                    <span
                      key={`slot-${slotIdx}`}
                      className="inline-flex items-center justify-center w-[76px] h-[26px] rounded-lg border border-dashed border-white/15 bg-white/[0.02] text-[9.5px] font-semibold text-white/30"
                    >
                      [{slotIdx + 1}] Vacío
                    </span>
                  );
                }
                const meta = POWER_META[power];
                return (
                  <button
                    key={`slot-${slotIdx}-${power}`}
                    type="button"
                    disabled={etapa !== 'JUGANDO'}
                    onClick={() => usarPoderGuardado(0, slotIdx)}
                    className="inline-flex items-center gap-1 px-2 h-[26px] rounded-lg border text-[10px] font-bold transition-transform hover:scale-[1.03] active:scale-95 disabled:opacity-45 cursor-pointer shadow-sm"
                    style={{
                      backgroundColor: meta.bg,
                      borderColor: meta.border,
                      color: meta.color,
                    }}
                    title={`Activar ${meta.label} (tecla ${slotIdx + 1})`}
                  >
                    <span className="text-[8.5px] opacity-75">[{slotIdx + 1}]</span>
                    {renderPowerIcon(power, 'w-3 h-3')}
                    <span>{meta.short}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {hud.rafaga0 > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 border border-amber-300/40 text-[10px] font-bold text-amber-200 tabular-nums">
                  <Zap className="w-3 h-3" />
                  {hud.rafaga0.toFixed(0)}s
                </span>
              )}
              {hud.gemelas0 > 0 && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-300/40 text-[10px] font-bold text-sky-200 tabular-nums">
                  <Sparkles className="w-3 h-3" />
                  {hud.gemelas0.toFixed(0)}s
                </span>
              )}
              {cantAumento > 0 && (
                <button
                  type="button"
                  disabled={etapa !== 'JUGANDO'}
                  onClick={() => usarCartaBonus('aumento')}
                  className="inline-flex items-center gap-1 px-2 h-[26px] rounded-lg border border-amber-300/55 bg-amber-500/20 text-amber-100 text-[10px] font-bold hover:bg-amber-500/32 disabled:opacity-40 cursor-pointer"
                  title="Gasta Aumento para +3 de carga"
                >
                  <Flame className="w-3 h-3" />
                  +3 ({cantAumento})
                </button>
              )}
              {cantProteccion > 0 && (
                <button
                  type="button"
                  disabled={etapa !== 'JUGANDO'}
                  onClick={() => usarCartaBonus('proteccion')}
                  className="inline-flex items-center gap-1 px-2 h-[26px] rounded-lg border border-emerald-300/55 bg-emerald-500/20 text-emerald-100 text-[10px] font-bold hover:bg-emerald-500/32 disabled:opacity-40 cursor-pointer"
                  title="Gasta Protección para +4 de escudo"
                >
                  <Shield className="w-3 h-3" />
                  +4 ({cantProteccion})
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
