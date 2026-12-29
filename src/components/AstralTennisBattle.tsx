import React, { useEffect, useRef, useState } from 'react';
import {
  Flame,
  Shield,
  Star,
  BrickWall,
  Play,
  Shuffle,
  Skull,
  Zap,
  Sparkles,
  RotateCcw,
  Sun,
  Moon,
  AlertTriangle,
} from 'lucide-react';
import {
  EstadoPartida,
  IdCarta,
  REGLAS,
  bonoFaseDeLider,
  esDia,
  estadisticasLiderActual,
  reproducirSonido,
  vidaAstroBatalla,
} from '../game';

// Arena vertical (formato retrato 9:15)
const ARENA_W = 540;
const ARENA_H = 880;
const PADDLE_Y_TOP = 84; // Rival (índice 1)
const PADDLE_Y_BOTTOM = ARENA_H - 84; // Humano (índice 0)
const PADDLE_BASE_W = 114;
const PADDLE_BOOST_W = 178;
const PADDLE_H = 16;
const ASTRO_X = ARENA_W / 2;
const ASTRO_Y = ARENA_H / 2;
const ASTRO_RADIUS = 50;
const STAR_RADIUS = 11;
const MIN_SPEED = 400;
const MAX_SPEED = 780;

const RETRATO_LIDER_MODAL: Record<string, string> = {
  Kopos: '/src/assets/images/kopos_astral_realistic_1798516136022.jpg',
  Neevas: '/src/assets/images/neevas_astral_realistic_1798516136269.jpg',
};

const ASTRAL_VERTICAL_BG = '/src/assets/images/astral_sky_vertical_1798580161016.jpg';

export type PowerId = 'cometa' | 'gemelas' | 'escudo' | 'muralla';
type CurseId = 'controles_invertidos' | 'velocidad_astral' | 'niebla_eclipse';
type Etapa =
  | 'VOTACION'
  | 'DUELO_VOTO'
  | 'RESUMEN_PODERES'
  | 'JUGANDO'
  | 'EXPLOSION'
  | 'RESULTADO_ASALTO'
  | 'RESULTADO_FINAL';

interface PowerDef {
  id: PowerId;
  nombre: string;
  resumen: string;
  accent: string;
  border: string;
  bg: string;
}

const PODERES: Record<PowerId, PowerDef> = {
  cometa: {
    id: 'cometa',
    nombre: 'Cometa',
    resumen: 'Estrella veloz que perfora 1 obstáculo y golpea x2 al astro.',
    accent: '#fde047',
    border: 'rgba(251, 191, 36, 0.55)',
    bg: 'rgba(120, 53, 15, 0.42)',
  },
  gemelas: {
    id: 'gemelas',
    nombre: 'Gemelas',
    resumen: 'Duplica una estrella en vuelo durante 7.5 segundos.',
    accent: '#7dd3fc',
    border: 'rgba(56, 189, 248, 0.55)',
    bg: 'rgba(12, 74, 110, 0.42)',
  },
  escudo: {
    id: 'escudo',
    nombre: 'Trampolín+',
    resumen: 'Amplía tu trampolín e imanta el rebote hacia el astro (6.5s).',
    accent: '#6ee7b7',
    border: 'rgba(52, 211, 153, 0.55)',
    bg: 'rgba(6, 78, 59, 0.42)',
  },
  muralla: {
    id: 'muralla',
    nombre: 'Muralla Doble',
    resumen: 'Doble arco zigzag aliado alrededor del astro (lado rival).',
    accent: '#f0abfc',
    border: 'rgba(232, 121, 249, 0.55)',
    bg: 'rgba(88, 28, 135, 0.42)',
  },
};

const TODOS_PODERES: PowerId[] = ['cometa', 'gemelas', 'escudo', 'muralla'];

const MALDICION_LABEL: Record<CurseId, string> = {
  controles_invertidos: 'Controles invertidos',
  velocidad_astral: 'Tormenta veloz',
  niebla_eclipse: 'Niebla del eclipse',
};

interface StarEntity {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: 0 | 1;
  cometa: boolean;
  pierceLeft: number;
  extra: boolean;
  life: number;
  trail: Array<{ x: number; y: number; cometa: boolean; owner: 0 | 1 }>;
  hitCooldownAstro: number;
  hitCooldownPad: [number, number];
}

interface Obstacle {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  lado: 0 | 1;
  hitFlash: number;
  kind: 'monolito' | 'cristal' | 'maldicion' | 'muralla_aliada';
  duenoMuralla?: 0 | 1;
  curse?: CurseId;
  angle?: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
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
}

interface ShootingStar {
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
  afectado: 0 | 1 | 'todos';
  tiempo: number;
  maxTiempo: number;
}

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

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function PowerIcon({ id, className = 'w-4 h-4' }: { id: PowerId; className?: string }) {
  if (id === 'cometa') return <Flame className={className} />;
  if (id === 'gemelas') return <Star className={className} />;
  if (id === 'escudo') return <Shield className={className} />;
  return <BrickWall className={className} />;
}

/** Genera obstáculos iniciales verticales simétricos + 4 obstáculos con maldición. */
function crearObstaculosIniciales(): Obstacle[] {
  const obs: Obstacle[] = [];
  let id = 1;
  const cursesPool: CurseId[] = [
    'controles_invertidos',
    'velocidad_astral',
    'niebla_eclipse',
    'controles_invertidos',
  ];
  let curseIdx = 0;

  for (const lado of [0, 1] as const) {
    // lado 0 = mitad inferior (humano), lado 1 = mitad superior (rival)
    const dirY = lado === 0 ? 1 : -1;

    // Fila interior de pilares protectores frente al astro
    for (const dx of [-136, -68, 68, 136]) {
      const esMaldicion = Math.abs(dx) === 68;
      obs.push({
        id: id++,
        x: ASTRO_X + dx,
        y: ASTRO_Y + dirY * (Math.abs(dx) === 136 ? 132 : 168),
        w: 44,
        h: 22,
        hp: esMaldicion ? 1 : 2,
        maxHp: esMaldicion ? 1 : 2,
        lado,
        hitFlash: 0,
        kind: esMaldicion ? 'maldicion' : Math.abs(dx) === 136 ? 'cristal' : 'monolito',
        curse: esMaldicion ? cursesPool[curseIdx++ % cursesPool.length] : undefined,
      });
    }

    // Dos pilares laterales que crean ángulos de rebote en vertical
    for (const dx of [-194, 194]) {
      obs.push({
        id: id++,
        x: ASTRO_X + dx,
        y: ASTRO_Y + dirY * 252,
        w: 50,
        h: 20,
        hp: 2,
        maxHp: 2,
        lado,
        hitFlash: 0,
        kind: 'monolito',
      });
    }
  }

  return obs;
}

/**
 * Crea la Muralla Semicircular Doble Zigzag alrededor del Sol/Luna,
 * situada en la mitad del lado del RIVAL, del color del ALIADO.
 * - Anillo interior: 5 bloques en índices pares (0, 2, 4, 6, 8)
 * - Espacio de separación de 1 bloque entre anillos
 * - Anillo exterior: 4 bloques en índices impares (1, 3, 5, 7)
 */
function crearMurallaSemicircularDoble(dueno: 0 | 1, startId: number): Obstacle[] {
  const obs: Obstacle[] = [];
  let id = startId;

  // Si dueno === 0 (humano abajo), la muralla va en la mitad superior (rival, ángulos PI..2PI)
  // Si dueno === 1 (rival arriba), la muralla va en la mitad inferior (humano, ángulos 0..PI)
  const startAng = dueno === 0 ? Math.PI + 0.14 : 0.14;
  const endAng = dueno === 0 ? Math.PI * 2 - 0.14 : Math.PI - 0.14;
  const totalSlots = 9;
  const step = (endAng - startAng) / (totalSlots - 1);

  const rInner = ASTRO_RADIUS + 54; // 104px
  const rOuter = rInner + 46; // 150px (espacio libre de ~1 bloque entre anillos)

  for (let i = 0; i < totalSlots; i++) {
    const ang = startAng + i * step;
    const esPar = i % 2 === 0;
    const r = esPar ? rInner : rOuter;
    const ox = ASTRO_X + Math.cos(ang) * r;
    const oy = ASTRO_Y + Math.sin(ang) * r;

    obs.push({
      id: id++,
      x: ox,
      y: oy,
      w: 28,
      h: 18,
      hp: 1,
      maxHp: 1,
      lado: dueno === 0 ? 1 : 0,
      hitFlash: 0.9,
      kind: 'muralla_aliada',
      duenoMuralla: dueno,
      angle: ang + Math.PI / 2,
    });
  }
  return obs;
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
  const esSolarAstro = esDia(estado);
  const nombreAstro: 'Sol' | 'Luna' = esSolarAstro ? 'Sol' : 'Luna';
  const vidaAstroMax = estado.batalla?.vidaAstroMax ?? vidaAstroBatalla(estado);
  const ventajaEquinoccio: 0 | 1 = estado.batalla?.turno ?? 0;

  const colorHumano = humano.lider === 'Kopos' ? '#fbbf24' : '#38bdf8';
  const colorHumanoSoft = humano.lider === 'Kopos' ? '#fef08a' : '#bae6fd';
  const colorRival = rival.lider === 'Kopos' ? '#fbbf24' : '#38bdf8';
  const colorRivalSoft = rival.lider === 'Kopos' ? '#fef08a' : '#bae6fd';
  const colorAstro = esSolarAstro ? '#f59e0b' : '#7dd3fc';
  const colorAstroCore = esSolarAstro ? '#fef3c7' : '#f0f9ff';

  const danioCastilloPotencial = (idxGanador: 0 | 1) => {
    const j = estado.jugadores[idxGanador];
    return Math.min(
      REGLAS.maxDanioTerritorioLider,
      estadisticasLiderActual(estado).ataque + bonoFaseDeLider(estado, j)
    );
  };

  const cantAumento = humano.mano.filter((id) => id === 'aumento').length;
  const cantProteccion = humano.mano.filter((id) => id === 'proteccion').length;

  // Estados de votación, duelo de voto, serie Bo3 y juego
  const [etapa, setEtapa] = useState<Etapa>('VOTACION');
  const [poderesElegidos, setPoderesElegidos] = useState<PowerId[]>([]);
  const [votoActual, setVotoActual] = useState<{
    humano: PowerId | 'aleatorio';
    rival: PowerId | 'aleatorio';
    resultadoMsg: string;
  } | null>(null);
  const [dueloPos, setDueloPos] = useState(50); // 0..100 barra del duelo Sol vs Luna
  const [dueloResultado, setDueloResultado] = useState<string | null>(null);

  // Serie al mejor de 3
  const [victoriasSerie, setVictoriasSerie] = useState<[number, number]>([0, 0]);
  const [numeroAsalto, setNumeroAsalto] = useState(1);
  const [totalesSerie, setTotalesSerie] = useState({
    golpes0: 0,
    golpes1: 0,
    obstaculosRotos: 0,
    ultimoGanadorAsalto: ventajaEquinoccio as 0 | 1,
    ultimoGolpeador: ventajaEquinoccio as 0 | 1,
    golpesAsalto0: 0,
    golpesAsalto1: 0,
  });

  const [hud, setHud] = useState({
    vidaAstro: vidaAstroMax,
    golpes0: 0,
    golpes1: 0,
    obstaculosRestantes: 12,
    obstaculosRotos: 0,
    murallasAliadas0: 0,
    murallasAliadas1: 0,
    cometaListo0: false,
    escudoTiempo0: 0,
    gemelasActivas: false,
    ultimoGolpeador: ventajaEquinoccio,
    usos0: {} as Partial<Record<PowerId, number>>,
    maldicionActiva: null as ActiveCurse | null,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const portraitBottomRef = useRef<HTMLImageElement | null>(null);
  const portraitTopRef = useRef<HTMLImageElement | null>(null);
  const sonidoRef = useRef(sonidoActivo);
  const reducirRef = useRef(reducirAnimaciones);
  const etapaRef = useRef<Etapa>('VOTACION');
  const faseRef = useRef(estado.fase);
  const poderesRef = useRef<PowerId[]>([]);
  const dueloDirRef = useRef(1);
  const dueloActiveRef = useRef(false);

  sonidoRef.current = sonidoActivo;
  reducirRef.current = reducirAnimaciones;
  faseRef.current = estado.fase;
  poderesRef.current = poderesElegidos;

  const gameRef = useRef({
    stars: [] as StarEntity[],
    obstacles: crearObstaculosIniciales(),
    particles: [] as Particle[],
    texts: [] as FloatingText[],
    shootingStars: [] as ShootingStar[],
    bgStars: Array.from({ length: 110 }, (_, i) => ({
      x: ((i * 197.3) % 1) * ARENA_W,
      y: ((i * 353.7) % 1) * ARENA_H,
      r: 0.7 + ((i * 29) % 10) * 0.16,
      tw: i * 0.71,
      layer: (i % 3) + 1,
    })),
    dust: Array.from({ length: 28 }, (_, i) => ({
      ang: (i / 28) * Math.PI * 2,
      rad: 85 + (i % 5) * 44,
      spd: (i % 2 === 0 ? 1 : -1) * (0.12 + (i % 4) * 0.04),
      size: 1.4 + (i % 3) * 0.9,
      alpha: 0.25 + (i % 4) * 0.12,
    })),
    nextStarId: 1,
    nextObsId: 100,
    paddleX: [ASTRO_X, ASTRO_X] as [number, number],
    paddleTargetX: ASTRO_X,
    paddleRecoil: [0, 0] as [number, number],
    paddleShield: [0, 0] as [number, number],
    cometaArmado: [false, false] as [boolean, boolean],
    usos: [{} as Partial<Record<PowerId, number>>, {} as Partial<Record<PowerId, number>>] as [
      Partial<Record<PowerId, number>>,
      Partial<Record<PowerId, number>>,
    ],
    golpes: [0, 0] as [number, number],
    vidaAstro: vidaAstroMax,
    obstaculosRotos: 0,
    ultimoGolpeador: ventajaEquinoccio as 0 | 1,
    astroFlash: 0,
    astroPulse: 0,
    shake: 0,
    hitStop: 0,
    explosionTimer: 0,
    aiWander: 0,
    aiTimer: 0,
    aiPowerCooldown: 2.8,
    keys: { left: false, right: false },
    pointerActive: false,
    time: 0,
    meteorTimer: 1.8,
    lastHudSync: 0,
    flashAlpha: 0,
    curse: null as ActiveCurse | null,
  });

  // Precarga de imágenes de fondo y retratos
  useEffect(() => {
    const bg = new Image();
    bg.referrerPolicy = 'no-referrer';
    bg.src = ASTRAL_VERTICAL_BG;
    bg.onload = () => {
      bgImgRef.current = bg;
    };

    const pB = new Image();
    pB.referrerPolicy = 'no-referrer';
    pB.src = RETRATO_LIDER_MODAL[humano.lider];
    pB.onload = () => {
      portraitBottomRef.current = pB;
    };

    const pT = new Image();
    pT.referrerPolicy = 'no-referrer';
    pT.src = RETRATO_LIDER_MODAL[rival.lider];
    pT.onload = () => {
      portraitTopRef.current = pT;
    };
  }, [humano.lider, rival.lider]);

  // Animación del cursor del duelo Sol y Luna cuando hay voto distinto
  useEffect(() => {
    if (etapa !== 'DUELO_VOTO' || dueloResultado) {
      dueloActiveRef.current = false;
      return;
    }
    dueloActiveRef.current = true;
    let raf = 0;
    let last = performance.now();
    let pos = 18;
    const step = (now: number) => {
      if (!dueloActiveRef.current) return;
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      pos += dueloDirRef.current * dt * 118;
      if (pos >= 96) {
        pos = 96;
        dueloDirRef.current = -1;
      } else if (pos <= 4) {
        pos = 4;
        dueloDirRef.current = 1;
      }
      setDueloPos(pos);
      raf = window.requestAnimationFrame(step);
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      dueloActiveRef.current = false;
      window.cancelAnimationFrame(raf);
    };
  }, [etapa, dueloResultado]);

  const spawnStar = (
    owner: 0 | 1,
    extra = false,
    baseX?: number,
    baseY?: number,
    vxBias = 0
  ) => {
    const g = gameRef.current;
    // En vertical: dueño 0 (abajo) dispara hacia arriba (-Y); dueño 1 (arriba) hacia abajo (+Y)
    const dirY = owner === 0 ? -1 : 1;
    const speed = extra ? 490 : 445;
    const angleFromVertical = vxBias !== 0 ? vxBias : (Math.random() - 0.5) * 0.56;
    const star: StarEntity = {
      id: g.nextStarId++,
      x: baseX ?? g.paddleX[owner],
      y: baseY ?? (owner === 0 ? PADDLE_Y_BOTTOM - 32 : PADDLE_Y_TOP + 32),
      vx: Math.sin(angleFromVertical) * speed,
      vy: Math.cos(angleFromVertical) * speed * dirY,
      owner,
      cometa: false,
      pierceLeft: 0,
      extra,
      life: extra ? 7.5 : 99999,
      trail: [],
      hitCooldownAstro: 0,
      hitCooldownPad: [0, 0],
    };
    g.stars.push(star);
    return star;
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
    const g = gameRef.current;
    const mult = reducirRef.current ? 0.45 : 1;
    const total = Math.max(4, Math.round(count * mult));
    if (withRing) {
      g.particles.push({
        x,
        y,
        vx: 0,
        vy: 0,
        size: 14,
        color,
        alpha: 0.92,
        life: 0.45,
        maxLife: 0.45,
        ring: true,
      });
    }
    for (let i = 0; i < total; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.34 + Math.random() * 0.48;
      g.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.2 + Math.random() * 4.4,
        color,
        alpha: 1,
        life: maxLife,
        maxLife,
      });
    }
  };

  const spawnFloatingText = (
    x: number,
    y: number,
    text: string,
    color: string,
    big = false
  ) => {
    gameRef.current.texts.push({
      x: clamp(x, 76, ARENA_W - 76),
      y: clamp(y, 64, ARENA_H - 64),
      vy: big ? -52 : -40,
      text,
      color,
      life: big ? 1.25 : 0.92,
      maxLife: big ? 1.25 : 0.92,
      big,
    });
  };

  const syncHud = () => {
    const g = gameRef.current;
    setHud({
      vidaAstro: Math.max(0, Math.ceil(g.vidaAstro)),
      golpes0: g.golpes[0],
      golpes1: g.golpes[1],
      obstaculosRestantes: g.obstacles.filter((o) => o.hp > 0 && o.kind !== 'muralla_aliada').length,
      obstaculosRotos: g.obstaculosRotos,
      murallasAliadas0: g.obstacles.filter(
        (o) => o.hp > 0 && o.kind === 'muralla_aliada' && o.duenoMuralla === 0
      ).length,
      murallasAliadas1: g.obstacles.filter(
        (o) => o.hp > 0 && o.kind === 'muralla_aliada' && o.duenoMuralla === 1
      ).length,
      cometaListo0: g.cometaArmado[0],
      escudoTiempo0: g.paddleShield[0],
      gemelasActivas: g.stars.some((s) => s.extra),
      ultimoGolpeador: g.ultimoGolpeador,
      usos0: { ...g.usos[0] },
      maldicionActiva: g.curse ? { ...g.curse } : null,
    });
  };

  const fijarPoderYAvanzar = (nuevo: PowerId[]) => {
    setPoderesElegidos(nuevo);
    setDueloResultado(null);
    setVotoActual(null);
    if (nuevo.length >= 2) {
      etapaRef.current = 'RESUMEN_PODERES';
      setEtapa('RESUMEN_PODERES');
    } else {
      etapaRef.current = 'VOTACION';
      setEtapa('VOTACION');
    }
  };

  const votarPoder = (eleccion: PowerId | 'aleatorio') => {
    const disponibles = TODOS_PODERES.filter((p) => !poderesElegidos.includes(p));
    if (disponibles.length === 0) return;

    // La IA vota un poder de los disponibles (20% probabilidad de Aleatorio)
    const votoRival: PowerId | 'aleatorio' =
      Math.random() < 0.22
        ? 'aleatorio'
        : disponibles[Math.floor(Math.random() * disponibles.length)];

    reproducirSonido('seleccionar', sonidoRef.current);

    if (eleccion === 'aleatorio' || votoRival === 'aleatorio') {
      const elegido =
        eleccion === 'aleatorio' && votoRival === 'aleatorio'
          ? disponibles[Math.floor(Math.random() * disponibles.length)]
          : eleccion === 'aleatorio'
            ? (votoRival as PowerId)
            : (eleccion as PowerId);
      const siguiente = [...poderesElegidos, elegido];
      setVotoActual({
        humano: eleccion,
        rival: votoRival,
        resultadoMsg:
          eleccion === 'aleatorio' && votoRival === 'aleatorio'
            ? `Ambos eligieron Aleatorio: se activa ${PODERES[elegido].nombre}.`
            : `Voto Aleatorio: entra ${PODERES[elegido].nombre} sin duelo.`,
      });
      setTimeout(() => fijarPoderYAvanzar(siguiente), 900);
      return;
    }

    if (eleccion === votoRival) {
      const siguiente = [...poderesElegidos, eleccion];
      setVotoActual({
        humano: eleccion,
        rival: votoRival,
        resultadoMsg: `¡Consenso astral! Ambos votaron ${PODERES[eleccion].nombre}.`,
      });
      setTimeout(() => fijarPoderYAvanzar(siguiente), 900);
      return;
    }

    // Votos distintos: se dispara el Duelo de Estrella Sol y Luna
    setVotoActual({
      humano: eleccion,
      rival: votoRival,
      resultadoMsg: 'Votos distintos: ¡Duelo de Estrella Sol y Luna!',
    });
    setDueloResultado(null);
    dueloDirRef.current = 1;
    etapaRef.current = 'DUELO_VOTO';
    setEtapa('DUELO_VOTO');
  };

  const resolverDueloEstrella = () => {
    if (!dueloActiveRef.current || !votoActual) return;
    if (votoActual.humano === 'aleatorio' || votoActual.rival === 'aleatorio') return;
    dueloActiveRef.current = false;

    // Zona dorada central (38..62) favorece al humano
    const distancia = Math.abs(dueloPos - 50);
    const ganaHumano = distancia <= 16;
    const poderGanador = ganaHumano ? votoActual.humano : votoActual.rival;
    reproducirSonido(ganaHumano ? 'poder_astral' : 'golpe_astro', sonidoRef.current);
    setDueloResultado(
      ganaHumano
        ? `¡Estrella alineada! Se elige ${PODERES[poderGanador].nombre}.`
        : `${rival.lider} domina el pulso: se elige ${PODERES[poderGanador].nombre}.`
    );
    const siguiente = [...poderesElegidos, poderGanador];
    setTimeout(() => fijarPoderYAvanzar(siguiente), 1150);
  };

  const prepararAsalto = (asaltoNum: number, quienInicia: 0 | 1) => {
    const g = gameRef.current;
    g.stars = [];
    g.obstacles = crearObstaculosIniciales();
    g.particles = [];
    g.texts = [];
    g.paddleX = [ASTRO_X, ASTRO_X];
    g.paddleTargetX = ASTRO_X;
    g.paddleRecoil = [0, 0];
    g.paddleShield = [0, 0];
    g.cometaArmado = [false, false];
    g.golpes = [0, 0];
    g.vidaAstro = vidaAstroMax;
    g.obstaculosRotos = 0;
    g.ultimoGolpeador = quienInicia;
    g.astroFlash = 0;
    g.astroPulse = 0;
    g.shake = 0;
    g.hitStop = 0;
    g.flashAlpha = 0;
    g.curse = null;
    g.aiPowerCooldown = 2.6;

    // 1 uso de cada poder elegido por duelo
    const usosIni: Partial<Record<PowerId, number>> = {};
    for (const p of poderesRef.current) usosIni[p] = 1;
    g.usos = [{ ...usosIni }, { ...usosIni }];

    spawnStar(quienInicia, false, ASTRO_X + (Math.random() - 0.5) * 30, undefined, (Math.random() - 0.5) * 0.42);
    setNumeroAsalto(asaltoNum);
    etapaRef.current = 'JUGANDO';
    setEtapa('JUGANDO');
    reproducirSonido('fase', sonidoRef.current);
    syncHud();
  };

  const activarPoder = (jugador: 0 | 1, powerId: PowerId, gratis = false) => {
    const g = gameRef.current;
    if (etapaRef.current !== 'JUGANDO') return;
    if (!gratis) {
      const disp = g.usos[jugador][powerId] ?? 0;
      if (disp <= 0) return;
      g.usos[jugador][powerId] = 0;
    }

    const col = jugador === 0 ? colorHumano : colorRival;
    const colSoft = jugador === 0 ? colorHumanoSoft : colorRivalSoft;
    const py = jugador === 0 ? PADDLE_Y_BOTTOM : PADDLE_Y_TOP;

    if (powerId === 'cometa') {
      let potenciadas = 0;
      for (const s of g.stars) {
        if (s.owner === jugador && !s.cometa) {
          s.cometa = true;
          s.pierceLeft = 1;
          const mag = Math.hypot(s.vx, s.vy);
          const target = Math.min(MAX_SPEED, Math.max(mag * 1.38, 660));
          if (mag > 1) {
            s.vx = (s.vx / mag) * target;
            s.vy = (s.vy / mag) * target;
          }
          spawnBurst(s.x, s.y, colSoft, 16, 70, 220, true);
          potenciadas += 1;
        }
      }
      if (potenciadas === 0) g.cometaArmado[jugador] = true;
      reproducirSonido('poder_astral', sonidoRef.current);
      spawnFloatingText(
        g.paddleX[jugador],
        jugador === 0 ? py - 46 : py + 46,
        potenciadas > 0 ? '¡COMETA!' : 'Cometa listo',
        colSoft,
        true
      );
    } else if (powerId === 'gemelas') {
      const base = g.stars[0];
      const bx = base ? base.x : g.paddleX[jugador];
      const by = base ? base.y : jugador === 0 ? py - 34 : py + 34;
      const vxBias = base && base.vx > 0 ? -0.45 : 0.45;
      spawnStar(jugador, true, bx, by, vxBias);
      spawnBurst(bx, by, col, 20, 60, 240, true);
      reproducirSonido('poder_astral', sonidoRef.current);
      spawnFloatingText(bx, by - 22, '¡GEMELAS!', colSoft, true);
    } else if (powerId === 'escudo') {
      g.paddleShield[jugador] = 6.5;
      spawnBurst(g.paddleX[jugador], py, colSoft, 18, 45, 180, true);
      reproducirSonido('escudo', sonidoRef.current);
      spawnFloatingText(
        g.paddleX[jugador],
        jugador === 0 ? py - 48 : py + 48,
        '¡TRAMPOLÍN+!',
        colSoft,
        true
      );
    } else if (powerId === 'muralla') {
      const nuevos = crearMurallaSemicircularDoble(jugador, g.nextObsId);
      g.nextObsId += nuevos.length + 2;
      g.obstacles.push(...nuevos);
      for (const m of nuevos) {
        spawnBurst(m.x, m.y, colSoft, 6, 30, 110, false);
      }
      reproducirSonido('escudo', sonidoRef.current);
      spawnFloatingText(
        ASTRO_X,
        jugador === 0 ? ASTRO_Y - 120 : ASTRO_Y + 120,
        '¡MURALLA DOBLE!',
        colSoft,
        true
      );
    }
    syncHud();
  };

  const usarSobrecargaCarta = (id: 'aumento' | 'proteccion') => {
    if (etapaRef.current !== 'JUGANDO') return;
    if (id === 'aumento' && cantAumento > 0) {
      onCartaCielo('aumento');
      activarPoder(0, 'cometa', true);
    } else if (id === 'proteccion' && cantProteccion > 0) {
      onCartaCielo('proteccion');
      activarPoder(0, 'escudo', true);
    }
  };

  // Teclado: A/D o Flechas Izq/Der, Q/1 Poder 1, E/2 Poder 2, Espacio en duelo de voto
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') {
        e.preventDefault();
        gameRef.current.keys.left = true;
        gameRef.current.pointerActive = false;
      } else if (k === 'arrowright' || k === 'd') {
        e.preventDefault();
        gameRef.current.keys.right = true;
        gameRef.current.pointerActive = false;
      } else if (k === 'q' || k === '1') {
        const p0 = poderesRef.current[0];
        if (p0 && etapaRef.current === 'JUGANDO') activarPoder(0, p0);
      } else if (k === 'e' || k === '2') {
        const p1 = poderesRef.current[1];
        if (p1 && etapaRef.current === 'JUGANDO') activarPoder(0, p1);
      } else if (k === ' ' || k === 'enter') {
        if (etapaRef.current === 'DUELO_VOTO' && dueloActiveRef.current) {
          e.preventDefault();
          resolverDueloEstrella();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') gameRef.current.keys.left = false;
      if (k === 'arrowright' || k === 'd') gameRef.current.keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  // Bucle principal de renderizado y física vertical a 60fps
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

    const triggerAstroExplosion = () => {
      const g = gameRef.current;
      etapaRef.current = 'EXPLOSION';
      setEtapa('EXPLOSION');
      g.explosionTimer = reducirRef.current ? 1.15 : 2.0;
      g.flashAlpha = 0.9;
      g.shake = reducirRef.current ? 5 : 22;
      g.stars = [];
      spawnBurst(ASTRO_X, ASTRO_Y, colorAstroCore, 54, 80, 440, true);
      spawnBurst(ASTRO_X, ASTRO_Y, colorAstro, 58, 120, 500, true);
      spawnBurst(ASTRO_X, ASTRO_Y, '#ffffff', 30, 40, 290, false);
      reproducirSonido('explosion_astro', sonidoRef.current);
      syncHud();
    };

    const hitAstro = (star: StarEntity) => {
      const g = gameRef.current;
      const owner = star.owner;
      const impactos = star.cometa ? 2 : 1;
      const aplicados = Math.min(g.vidaAstro, impactos);
      g.vidaAstro = Math.max(0, g.vidaAstro - aplicados);
      g.golpes[owner] += aplicados;
      g.ultimoGolpeador = owner;
      g.astroFlash = 1;
      g.astroPulse = 1;
      g.shake = Math.max(g.shake, reducirRef.current ? 3 : star.cometa ? 12 : 7);
      g.hitStop = reducirRef.current ? 0 : star.cometa ? 0.045 : 0.024;

      const color = owner === 0 ? colorHumanoSoft : colorRivalSoft;
      spawnBurst(star.x, star.y, color, star.cometa ? 26 : 16, 70, 270, true);
      spawnFloatingText(
        ASTRO_X + (Math.random() - 0.5) * 44,
        ASTRO_Y + (owner === 0 ? -ASTRO_RADIUS - 14 : ASTRO_RADIUS + 14),
        `+${aplicados}`,
        color,
        true
      );
      reproducirSonido('golpe_astro', sonidoRef.current);

      star.cometa = false;
      star.pierceLeft = 0;

      if (g.vidaAstro <= 0) {
        triggerAstroExplosion();
        return;
      }
      syncHud();
    };

    const activarMaldicion = (curse: CurseId, quienRompio: 0 | 1, ox: number, oy: number) => {
      const g = gameRef.current;
      const duracion = 5.2;
      g.curse = {
        id: curse,
        afectado: curse === 'controles_invertidos' ? quienRompio : 'todos',
        tiempo: duracion,
        maxTiempo: duracion,
      };
      g.shake = Math.max(g.shake, 10);
      spawnBurst(ox, oy, '#c084fc', 26, 60, 280, true);
      spawnBurst(ox, oy, '#f43f5e', 16, 50, 210, false);
      reproducirSonido('golpe_astro', sonidoRef.current);
      spawnFloatingText(
        ox,
        oy - 14,
        curse === 'controles_invertidos'
          ? '¡CONTROLES INVERTIDOS!'
          : curse === 'velocidad_astral'
            ? '¡TORMENTA VELOZ!'
            : '¡NIEBLA ECLIPSE!',
        '#f5d0fe',
        true
      );
    };

    const update = (rawDt: number) => {
      const g = gameRef.current;
      const dt = Math.min(0.032, rawDt);
      g.time += dt;

      // Estrellas fugaces de fondo
      g.meteorTimer -= dt;
      if (g.meteorTimer <= 0 && !reducirRef.current) {
        g.meteorTimer = 2.1 + Math.random() * 2.8;
        const fromLeft = Math.random() < 0.5;
        g.shootingStars.push({
          x: fromLeft ? -20 : ARENA_W + 20,
          y: 60 + Math.random() * (ARENA_H * 0.55),
          vx: (fromLeft ? 1 : -1) * (290 + Math.random() * 210),
          vy: 140 + Math.random() * 140,
          len: 52 + Math.random() * 44,
          life: 1.4,
          maxLife: 1.4,
          color: Math.random() < 0.5 ? '#fde68a' : '#bae6fd',
        });
      }
      for (let i = g.shootingStars.length - 1; i >= 0; i--) {
        const ms = g.shootingStars[i];
        ms.life -= dt;
        ms.x += ms.vx * dt;
        ms.y += ms.vy * dt;
        if (ms.life <= 0) g.shootingStars.splice(i, 1);
      }

      if (g.hitStop > 0) {
        g.hitStop = Math.max(0, g.hitStop - dt);
        return;
      }

      g.shake = Math.max(0, g.shake - dt * 32);
      g.flashAlpha = Math.max(0, g.flashAlpha - dt * 1.15);
      g.astroFlash = Math.max(0, g.astroFlash - dt * 3.8);
      g.astroPulse = Math.max(0, g.astroPulse - dt * 2.8);
      g.paddleRecoil[0] = Math.max(0, g.paddleRecoil[0] - dt * 6);
      g.paddleRecoil[1] = Math.max(0, g.paddleRecoil[1] - dt * 6);

      // Partículas
      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          g.particles.splice(i, 1);
          continue;
        }
        if (p.ring) {
          p.size += dt * (etapaRef.current === 'EXPLOSION' ? 350 : 180);
          p.alpha = p.life / p.maxLife;
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= 0.96;
          p.vy *= 0.96;
          p.alpha = p.life / p.maxLife;
        }
      }

      // Textos flotantes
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

      for (const o of g.obstacles) {
        if (o.hitFlash > 0) o.hitFlash = Math.max(0, o.hitFlash - dt * 5);
      }

      if (etapaRef.current === 'EXPLOSION') {
        g.explosionTimer -= dt;
        if (Math.random() < (reducirRef.current ? 0.12 : 0.34) && g.explosionTimer > 0.5) {
          spawnBurst(
            ASTRO_X + (Math.random() - 0.5) * 90,
            ASTRO_Y + (Math.random() - 0.5) * 90,
            Math.random() < 0.5 ? colorAstro : colorAstroCore,
            6,
            40,
            230
          );
        }
        if (g.explosionTimer <= 0) {
          const g0 = g.golpes[0];
          const g1 = g.golpes[1];
          const ganadorAsalto: 0 | 1 = g0 === g1 ? ventajaEquinoccio : g0 > g1 ? 0 : 1;
          setVictoriasSerie((prev) => {
            const next: [number, number] = [
              prev[0] + (ganadorAsalto === 0 ? 1 : 0),
              prev[1] + (ganadorAsalto === 1 ? 1 : 0),
            ];
            const finSerie = next[0] >= 2 || next[1] >= 2;
            etapaRef.current = finSerie ? 'RESULTADO_FINAL' : 'RESULTADO_ASALTO';
            setEtapa(finSerie ? 'RESULTADO_FINAL' : 'RESULTADO_ASALTO');
            return next;
          });
          setTotalesSerie((prev) => ({
            golpes0: prev.golpes0 + g0,
            golpes1: prev.golpes1 + g1,
            obstaculosRotos: prev.obstaculosRotos + g.obstaculosRotos,
            ultimoGanadorAsalto: ganadorAsalto,
            ultimoGolpeador: g.ultimoGolpeador,
            golpesAsalto0: g0,
            golpesAsalto1: g1,
          }));
          syncHud();
        }
        return;
      }

      if (etapaRef.current !== 'JUGANDO') return;

      // Actualizar maldiciones y escudos
      if (g.curse) {
        g.curse.tiempo -= dt;
        if (g.curse.tiempo <= 0) {
          g.curse = null;
          spawnFloatingText(ASTRO_X, ASTRO_Y - 82, 'Maldición disipada', '#cbd5e1');
        }
      }
      g.paddleShield[0] = Math.max(0, g.paddleShield[0] - dt);
      g.paddleShield[1] = Math.max(0, g.paddleShield[1] - dt);

      const controlesInvertidos0 =
        g.curse?.id === 'controles_invertidos' && g.curse.afectado === 0;
      const controlesInvertidos1 =
        g.curse?.id === 'controles_invertidos' && g.curse.afectado === 1;

      // Movimiento humano (horizontal, con inversión si tiene maldición)
      const padW0 = g.paddleShield[0] > 0 ? PADDLE_BOOST_W : PADDLE_BASE_W;
      const keySpeed = 490;
      const moveLeft = controlesInvertidos0 ? g.keys.right : g.keys.left;
      const moveRight = controlesInvertidos0 ? g.keys.left : g.keys.right;
      if (moveLeft) g.paddleTargetX = g.paddleX[0] - keySpeed * dt;
      if (moveRight) g.paddleTargetX = g.paddleX[0] + keySpeed * dt;
      g.paddleTargetX = clamp(g.paddleTargetX, padW0 / 2 + 14, ARENA_W - padW0 / 2 - 14);
      g.paddleX[0] += (g.paddleTargetX - g.paddleX[0]) * Math.min(1, dt * (g.pointerActive ? 22 : 28));

      // IA rival (parte superior)
      const padW1 = g.paddleShield[1] > 0 ? PADDLE_BOOST_W : PADDLE_BASE_W;
      g.aiTimer -= dt;
      g.aiPowerCooldown -= dt;
      if (g.aiTimer <= 0) {
        g.aiTimer = 0.4;
        g.aiWander = (Math.random() - 0.5) * Math.max(20, 52 - faseRef.current * 8);
      }
      if (g.aiPowerCooldown <= 0) {
        const dispIA = poderesRef.current.filter((p) => (g.usos[1][p] ?? 0) > 0);
        if (dispIA.length > 0) {
          g.aiPowerCooldown = 3.8 + Math.random() * 2.5;
          const elegido = dispIA[Math.floor(Math.random() * dispIA.length)];
          activarPoder(1, elegido);
        } else {
          g.aiPowerCooldown = 10;
        }
      }

      let tracked = g.stars[0] ?? null;
      let bestScore = Infinity;
      for (const s of g.stars) {
        const dist = s.vy < 0 ? s.y - PADDLE_Y_TOP : s.y - PADDLE_Y_TOP + 520;
        if (dist < bestScore) {
          bestScore = dist;
          tracked = s;
        }
      }
      let aiTarget = tracked ? tracked.x + g.aiWander : ASTRO_X;
      if (controlesInvertidos1) {
        aiTarget = ARENA_W - aiTarget;
      }
      const aiSpeed = 285 + faseRef.current * 34;
      const diff = aiTarget - g.paddleX[1];
      g.paddleX[1] += clamp(diff, -aiSpeed * dt, aiSpeed * dt);
      g.paddleX[1] = clamp(g.paddleX[1], padW1 / 2 + 14, ARENA_W - padW1 / 2 - 14);

      const speedMult = g.curse?.id === 'velocidad_astral' ? 1.32 : 1;

      // Actualización de estrellas
      for (let i = g.stars.length - 1; i >= 0; i--) {
        const s = g.stars[i];
        s.hitCooldownAstro = Math.max(0, s.hitCooldownAstro - dt);
        s.hitCooldownPad[0] = Math.max(0, s.hitCooldownPad[0] - dt);
        s.hitCooldownPad[1] = Math.max(0, s.hitCooldownPad[1] - dt);

        if (s.extra) {
          s.life -= dt;
          if (s.life <= 0) {
            spawnBurst(s.x, s.y, '#e2e8f0', 10, 30, 120);
            g.stars.splice(i, 1);
            continue;
          }
        }

        // Sutil atracción orbital central para mantener duelos emocionantes
        const oxA = ASTRO_X - s.x;
        const oyA = ASTRO_Y - s.y;
        const distA = Math.hypot(oxA, oyA);
        if (distA > ASTRO_RADIUS + 18 && distA < 260) {
          const pull = 36;
          s.vx += (oxA / distA) * pull * dt;
          s.vy += (oyA / distA) * pull * dt;
        }

        const speed = Math.hypot(s.vx, s.vy);
        const cap = (s.cometa ? MAX_SPEED + 70 : MAX_SPEED) * speedMult;
        const floor = MIN_SPEED * speedMult;
        if (speed > cap) {
          s.vx = (s.vx / speed) * cap;
          s.vy = (s.vy / speed) * cap;
        } else if (speed < floor) {
          s.vx = (s.vx / Math.max(speed, 1)) * floor;
          s.vy = (s.vy / Math.max(speed, 1)) * floor;
        }

        s.x += s.vx * dt;
        s.y += s.vy * dt;

        // Evitar que se quede casi horizontal eterna
        if (Math.abs(s.vy) < 120) {
          s.vy = (s.vy >= 0 ? 1 : -1) * 145;
        }

        s.trail.push({ x: s.x, y: s.y, cometa: s.cometa, owner: s.owner });
        if (s.trail.length > (s.cometa ? 22 : 14)) s.trail.shift();

        // Paredes laterales (NO cambian el color de la bola)
        if (s.x - STAR_RADIUS < 12) {
          s.x = 12 + STAR_RADIUS;
          s.vx = Math.abs(s.vx) * 0.98;
          spawnBurst(12, s.y, s.owner === 0 ? colorHumanoSoft : colorRivalSoft, 6, 30, 110);
        } else if (s.x + STAR_RADIUS > ARENA_W - 12) {
          s.x = ARENA_W - 12 - STAR_RADIUS;
          s.vx = -Math.abs(s.vx) * 0.98;
          spawnBurst(ARENA_W - 12, s.y, s.owner === 0 ? colorHumanoSoft : colorRivalSoft, 6, 30, 110);
        }

        // Paredes traseras (cuando no le pegas y toca tu pared -> cambia al color del rival)
        if (s.y - STAR_RADIUS < 12) {
          // Tocó la pared del rival (arriba) -> bola se vuelve del humano (0)
          s.y = 12 + STAR_RADIUS;
          s.vy = Math.abs(s.vy) * 0.94;
          s.owner = 0;
          s.cometa = false;
          spawnBurst(s.x, 16, colorHumano, 12, 45, 160, true);
        } else if (s.y + STAR_RADIUS > ARENA_H - 12) {
          // Tocó tu pared (abajo) -> bola se vuelve del rival (1)
          s.y = ARENA_H - 12 - STAR_RADIUS;
          s.vy = -Math.abs(s.vy) * 0.94;
          s.owner = 1;
          s.cometa = false;
          spawnBurst(s.x, ARENA_H - 16, colorRival, 12, 45, 160, true);
        }

        // Colisión con trampolines (cuando uno la toca -> cambia a su color)
        for (const pIdx of [0, 1] as const) {
          if (s.hitCooldownPad[pIdx] > 0) continue;
          const px = g.paddleX[pIdx];
          const py = pIdx === 0 ? PADDLE_Y_BOTTOM : PADDLE_Y_TOP;
          const pw = g.paddleShield[pIdx] > 0 ? PADDLE_BOOST_W : PADDLE_BASE_W;
          const movingToward = pIdx === 0 ? s.vy > 0 : s.vy < 0;
          if (!movingToward) continue;

          if (
            Math.abs(s.x - px) <= pw / 2 + STAR_RADIUS + 4 &&
            Math.abs(s.y - py) <= PADDLE_H / 2 + STAR_RADIUS + 4
          ) {
            const rel = clamp((s.x - px) / (pw / 2), -1, 1);
            let outAngle = rel * 0.78;
            const dirY = pIdx === 0 ? -1 : 1;
            if (g.paddleShield[pIdx] > 0) {
              const toAstroAngle = Math.atan2(ASTRO_X - s.x, dirY * (ASTRO_Y - s.y));
              outAngle = outAngle * 0.42 + clamp(toAstroAngle, -0.58, 0.58) * 0.58;
            }
            const boostSpeed = Math.min(
              MAX_SPEED,
              Math.max(MIN_SPEED + 60, Math.hypot(s.vx, s.vy) * 1.07)
            );
            s.y = py + dirY * (PADDLE_H / 2 + STAR_RADIUS + 6);
            s.vx = Math.sin(outAngle) * boostSpeed;
            s.vy = Math.cos(outAngle) * boostSpeed * dirY;
            s.owner = pIdx;
            s.hitCooldownPad[pIdx] = 0.14;
            g.paddleRecoil[pIdx] = 1;

            if (g.cometaArmado[pIdx]) {
              g.cometaArmado[pIdx] = false;
              s.cometa = true;
              s.pierceLeft = 1;
              s.vx *= 1.3;
              s.vy *= 1.3;
              spawnFloatingText(
                px,
                py + dirY * 34,
                '¡COMETA!',
                pIdx === 0 ? colorHumanoSoft : colorRivalSoft,
                true
              );
            }
            spawnBurst(s.x, s.y, pIdx === 0 ? colorHumanoSoft : colorRivalSoft, 12, 50, 200, true);
            reproducirSonido('bounce_astral', sonidoRef.current);
          }
        }

        // Colisión con obstáculos (incluye Muralla Doble aliada y Maldiciones)
        for (const o of g.obstacles) {
          if (o.hp <= 0) continue;
          const closestX = clamp(s.x, o.x - o.w / 2, o.x + o.w / 2);
          const closestY = clamp(s.y, o.y - o.h / 2, o.y + o.h / 2);
          const dx = s.x - closestX;
          const dy = s.y - closestY;
          if (dx * dx + dy * dy <= STAR_RADIUS * STAR_RADIUS) {
            const dmg = s.cometa ? 2 : 1;
            o.hp = Math.max(0, o.hp - dmg);
            o.hitFlash = 1;

            if (o.kind === 'muralla_aliada' && o.duenoMuralla !== undefined) {
              // Regla exacta: estos obstáculos ponen la bola del color del aliado y solo desaparecen rompiéndolos
              s.owner = o.duenoMuralla;
              const colMur = o.duenoMuralla === 0 ? colorHumanoSoft : colorRivalSoft;
              spawnBurst(o.x, o.y, colMur, 18, 60, 240, true);
              spawnFloatingText(o.x, o.y - 12, 'Color aliado', colMur);
              reproducirSonido('obstaculo_roto', sonidoRef.current);
              g.obstaculosRotos += 1;
            } else if (o.hp <= 0) {
              g.obstaculosRotos += 1;
              if (o.kind === 'maldicion' && o.curse) {
                activarMaldicion(o.curse, s.owner, o.x, o.y);
              } else {
                spawnBurst(
                  o.x,
                  o.y,
                  o.kind === 'cristal' ? '#bae6fd' : '#fcd34d',
                  18,
                  60,
                  250,
                  true
                );
                reproducirSonido('obstaculo_roto', sonidoRef.current);
              }
            } else {
              spawnBurst(closestX, closestY, '#e2e8f0', 8, 40, 140);
              reproducirSonido('bounce_astral', sonidoRef.current);
            }

            if (s.cometa && s.pierceLeft > 0) {
              s.pierceLeft -= 1;
              spawnFloatingText(o.x, o.y - 16, '¡Perfora!', colorAstroCore);
            } else {
              const overlapX = o.w / 2 + STAR_RADIUS - Math.abs(s.x - o.x);
              const overlapY = o.h / 2 + STAR_RADIUS - Math.abs(s.y - o.y);
              if (overlapX < overlapY) {
                s.vx = -s.vx;
                s.x += (s.x < o.x ? -1 : 1) * (overlapX + 2);
              } else {
                s.vy = -s.vy;
                s.y += (s.y < o.y ? -1 : 1) * (overlapY + 2);
              }
            }
            break;
          }
        }

        // Colisión con el Sol / Luna central
        if (s.hitCooldownAstro <= 0) {
          const dx = s.x - ASTRO_X;
          const dy = s.y - ASTRO_Y;
          const minDist = ASTRO_RADIUS + STAR_RADIUS;
          const distSq = dx * dx + dy * dy;
          if (distSq <= minDist * minDist) {
            const dist = Math.max(1, Math.sqrt(distSq));
            const nx = dx / dist;
            const ny = dy / dist;
            const dot = s.vx * nx + s.vy * ny;
            s.vx = (s.vx - 2 * dot * nx) * 1.03;
            s.vy = (s.vy - 2 * dot * ny) * 1.03;
            s.x = ASTRO_X + nx * (minDist + 3);
            s.y = ASTRO_Y + ny * (minDist + 3);
            s.hitCooldownAstro = 0.22;
            hitAstro(s);
            if (etapaRef.current !== 'JUGANDO') return;
          }
        }
      }

      if (g.time - g.lastHudSync > 0.08) {
        g.lastHudSync = g.time;
        syncHud();
      }
    };

    const drawStarShape = (
      x: number,
      y: number,
      outerR: number,
      innerR: number,
      rot: number,
      fill: string,
      glow: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.shadowColor = glow;
      ctx.shadowBlur = 18;
      ctx.fillStyle = fill;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const r = i % 2 === 0 ? outerR : innerR;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const drawPaddle = (pIdx: 0 | 1) => {
      const g = gameRef.current;
      const x = g.paddleX[pIdx];
      const y = pIdx === 0 ? PADDLE_Y_BOTTOM : PADDLE_Y_TOP;
      const shield = g.paddleShield[pIdx] > 0;
      const pw = shield ? PADDLE_BOOST_W : PADDLE_BASE_W;
      const dirY = pIdx === 0 ? -1 : 1;
      const recoil = g.paddleRecoil[pIdx] * -dirY * 8;
      const col = pIdx === 0 ? colorHumano : colorRival;
      const colSoft = pIdx === 0 ? colorHumanoSoft : colorRivalSoft;
      const img = pIdx === 0 ? portraitBottomRef.current : portraitTopRef.current;

      ctx.save();
      ctx.translate(x, y + recoil);

      // Medallón del líder detrás del trampolín
      const portY = -dirY * 32;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, portY, 21, 0, Math.PI * 2);
      ctx.fillStyle = '#070b18';
      ctx.fill();
      ctx.clip();
      if (img) {
        ctx.drawImage(img, -21, portY - 21, 42, 42);
      }
      ctx.restore();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, portY, 21, 0, Math.PI * 2);
      ctx.stroke();

      // Arco elástico horizontal de trampolín astral
      ctx.shadowColor = col;
      ctx.shadowBlur = shield ? 28 : g.cometaArmado[pIdx] ? 24 : 16;
      const curve = dirY * (16 + g.paddleRecoil[pIdx] * 10);

      ctx.strokeStyle = `${col}88`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-pw / 2, -dirY * 4);
      ctx.lineTo(pw / 2, -dirY * 4);
      ctx.stroke();

      const grad = ctx.createLinearGradient(-pw / 2, 0, pw / 2, 0);
      grad.addColorStop(0, col);
      grad.addColorStop(0.5, g.cometaArmado[pIdx] ? '#ffffff' : colSoft);
      grad.addColorStop(1, col);
      ctx.strokeStyle = grad;
      ctx.lineWidth = shield ? 10 : 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-pw / 2, -dirY * 2);
      ctx.quadraticCurveTo(0, curve, pw / 2, -dirY * 2);
      ctx.stroke();

      if (shield) {
        ctx.strokeStyle = `${colSoft}bb`;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-pw / 2 - 4, dirY * 8);
        ctx.quadraticCurveTo(0, curve + dirY * 12, pw / 2 + 4, dirY * 8);
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawCelestialBackdrop = () => {
      const g = gameRef.current;

      // Fondo base espacial profundo
      ctx.fillStyle = '#040611';
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);

      // Arte 9:16 cósmico generado
      if (bgImgRef.current) {
        ctx.save();
        ctx.globalAlpha = 0.62;
        ctx.drawImage(bgImgRef.current, 0, 0, ARENA_W, ARENA_H);
        ctx.restore();
      }

      // Respiración cromática lunar (arriba) vs solar (abajo)
      const topGlow = ctx.createRadialGradient(ASTRO_X, 90, 20, ASTRO_X, 110, 320);
      topGlow.addColorStop(0, 'rgba(56, 189, 248, 0.20)');
      topGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = topGlow;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H * 0.55);

      const botGlow = ctx.createRadialGradient(ASTRO_X, ARENA_H - 90, 20, ASTRO_X, ARENA_H - 110, 320);
      botGlow.addColorStop(0, 'rgba(245, 158, 11, 0.22)');
      botGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = botGlow;
      ctx.fillRect(0, ARENA_H * 0.45, ARENA_W, ARENA_H * 0.55);

      // Líneas sutiles de constelación geométrica
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 230, 138, 0.11)';
      ctx.lineWidth = 1;
      const hexR = 212;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = g.time * 0.04 + (i * Math.PI) / 3;
        const hx = ASTRO_X + Math.cos(a) * hexR;
        const hy = ASTRO_Y + Math.sin(a) * hexR;
        if (i === 0) ctx.moveTo(hx, hy);
        else ctx.lineTo(hx, hy);
      }
      ctx.closePath();
      ctx.stroke();

      // Anillos astrolábicos monumentales detrás del centro
      ctx.translate(ASTRO_X, ASTRO_Y);
      ctx.rotate(-g.time * 0.08);
      ctx.strokeStyle = esSolarAstro ? 'rgba(251, 191, 36, 0.14)' : 'rgba(125, 211, 252, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 196, 0, Math.PI * 2);
      ctx.stroke();
      for (let t = 0; t < 24; t++) {
        const ang = (t / 24) * Math.PI * 2;
        const r0 = t % 3 === 0 ? 186 : 191;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r0, Math.sin(ang) * r0);
        ctx.lineTo(Math.cos(ang) * 202, Math.sin(ang) * 202);
        ctx.stroke();
      }
      ctx.restore();

      // Estrellas titilantes en 3 capas de paralaje
      for (const st of g.bgStars) {
        const a = 0.22 + 0.58 * (0.5 + 0.5 * Math.sin(g.time * (1.2 + st.layer * 0.6) + st.tw));
        const shiftX = Math.sin(g.time * 0.12 + st.tw) * st.layer * 2.2;
        ctx.fillStyle = st.layer === 3 ? `rgba(254,240,138,${a.toFixed(2)})` : `rgba(226,232,240,${a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(st.x + shiftX, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Polvo cósmico orbitando
      for (const d of g.dust) {
        const ang = d.ang + g.time * d.spd;
        const dx = ASTRO_X + Math.cos(ang) * d.rad;
        const dy = ASTRO_Y + Math.sin(ang) * (d.rad * 1.15);
        ctx.fillStyle = esSolarAstro
          ? `rgba(254,215,170,${d.alpha})`
          : `rgba(186,230,253,${d.alpha})`;
        ctx.beginPath();
        ctx.arc(dx, dy, d.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // Estrellas fugaces
      for (const ms of g.shootingStars) {
        const frac = clamp(ms.life / ms.maxLife, 0, 1);
        const mag = Math.hypot(ms.vx, ms.vy);
        const tx = ms.x - (ms.vx / mag) * ms.len;
        const ty = ms.y - (ms.vy / mag) * ms.len;
        const grad = ctx.createLinearGradient(ms.x, ms.y, tx, ty);
        grad.addColorStop(0, ms.color);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.save();
        ctx.globalAlpha = frac * 0.85;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(ms.x, ms.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }

      // Viñeta legible para el corredor de juego
      const vig = ctx.createRadialGradient(ASTRO_X, ASTRO_Y, 80, ASTRO_X, ASTRO_Y, ARENA_H * 0.54);
      vig.addColorStop(0, esSolarAstro ? 'rgba(245,158,11,0.09)' : 'rgba(56,189,248,0.10)');
      vig.addColorStop(1, 'rgba(3,5,14,0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, ARENA_W, ARENA_H);
    };

    const drawAstroCore = () => {
      const g = gameRef.current;
      if (etapaRef.current === 'EXPLOSION' || etapaRef.current === 'RESULTADO_ASALTO' || etapaRef.current === 'RESULTADO_FINAL') {
        if (etapaRef.current === 'EXPLOSION') {
          const glowR = 80 + (1 - clamp(g.explosionTimer / 2.0, 0, 1)) * 180;
          const rg = ctx.createRadialGradient(ASTRO_X, ASTRO_Y, 6, ASTRO_X, ASTRO_Y, glowR);
          rg.addColorStop(0, 'rgba(255,255,255,0.75)');
          rg.addColorStop(0.38, esSolarAstro ? 'rgba(251,191,36,0.45)' : 'rgba(56,189,248,0.45)');
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(ASTRO_X, ASTRO_Y, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      const pct = clamp(g.vidaAstro / vidaAstroMax, 0, 1);
      const pulse = 1 + Math.sin(g.time * 4) * 0.032 + g.astroPulse * 0.14;
      const r = ASTRO_RADIUS * pulse;

      const coronaR = r * (2.25 + (1 - pct) * 0.48);
      const corona = ctx.createRadialGradient(ASTRO_X, ASTRO_Y, r * 0.35, ASTRO_X, ASTRO_Y, coronaR);
      if (esSolarAstro) {
        corona.addColorStop(0, 'rgba(254, 243, 199, 0.94)');
        corona.addColorStop(0.34, 'rgba(245, 158, 11, 0.46)');
        corona.addColorStop(0.7, 'rgba(217, 119, 6, 0.12)');
        corona.addColorStop(1, 'rgba(0,0,0,0)');
      } else {
        corona.addColorStop(0, 'rgba(240, 249, 255, 0.94)');
        corona.addColorStop(0.35, 'rgba(56, 189, 248, 0.46)');
        corona.addColorStop(0.7, 'rgba(30, 58, 138, 0.16)');
        corona.addColorStop(1, 'rgba(0,0,0,0)');
      }
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(ASTRO_X, ASTRO_Y, coronaR, 0, Math.PI * 2);
      ctx.fill();

      // Anillo astrolábico interior giratorio
      ctx.save();
      ctx.translate(ASTRO_X, ASTRO_Y);
      ctx.rotate(g.time * 0.42);
      ctx.strokeStyle = esSolarAstro ? 'rgba(253,224,71,0.42)' : 'rgba(186,230,253,0.42)';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 9]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Esfera
      ctx.save();
      const sphere = ctx.createRadialGradient(
        ASTRO_X - r * 0.25,
        ASTRO_Y - r * 0.28,
        r * 0.12,
        ASTRO_X,
        ASTRO_Y,
        r
      );
      if (g.astroFlash > 0.25) {
        sphere.addColorStop(0, '#ffffff');
        sphere.addColorStop(1, colorAstroCore);
      } else if (esSolarAstro) {
        sphere.addColorStop(0, '#fffbeb');
        sphere.addColorStop(0.45, '#fbbf24');
        sphere.addColorStop(0.85, '#d97706');
        sphere.addColorStop(1, '#92400e');
      } else {
        sphere.addColorStop(0, '#f8fafc');
        sphere.addColorStop(0.48, '#bae6fd');
        sphere.addColorStop(0.85, '#3b82f6');
        sphere.addColorStop(1, '#1e3a8a');
      }
      ctx.fillStyle = sphere;
      ctx.beginPath();
      ctx.arc(ASTRO_X, ASTRO_Y, r, 0, Math.PI * 2);
      ctx.fill();

      // Anillo de vida
      ctx.strokeStyle = 'rgba(5,8,20,0.65)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(ASTRO_X, ASTRO_Y, r + 9, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = pct > 0.45 ? colorAstroCore : pct > 0.2 ? '#fbbf24' : '#fb7185';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(ASTRO_X, ASTRO_Y, r + 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
      ctx.stroke();

      // Grietas luminosas al bajar PV
      if (pct < 0.78) {
        const crackCount = pct < 0.25 ? 6 : pct < 0.5 ? 4 : 2;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.1;
        for (let c = 0; c < crackCount; c++) {
          const ang = (c / 6) * Math.PI * 2 + 0.4;
          ctx.beginPath();
          ctx.moveTo(ASTRO_X + Math.cos(ang) * (r * 0.18), ASTRO_Y + Math.sin(ang) * (r * 0.18));
          ctx.lineTo(
            ASTRO_X + Math.cos(ang + 0.2) * (r * 0.56),
            ASTRO_Y + Math.sin(ang + 0.2) * (r * 0.56)
          );
          ctx.lineTo(
            ASTRO_X + Math.cos(ang - 0.12) * (r * 0.94),
            ASTRO_Y + Math.sin(ang - 0.12) * (r * 0.94)
          );
          ctx.stroke();
        }
      }

      ctx.fillStyle = '#070b18';
      ctx.font = '700 28px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(Math.ceil(g.vidaAstro)), ASTRO_X, ASTRO_Y + 1);
      ctx.font = '600 9.5px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = 'rgba(7,11,24,0.82)';
      ctx.fillText(nombreAstro.toUpperCase(), ASTRO_X, ASTRO_Y + 23);
      ctx.restore();
    };

    const draw = () => {
      const g = gameRef.current;
      ctx.save();

      if (g.shake > 0.3 && !reducirRef.current) {
        ctx.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
      }

      drawCelestialBackdrop();

      // Líneas finas de cancha vertical
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.strokeRect(12, 12, ARENA_W - 24, ARENA_H - 24);

      ctx.save();
      ctx.setLineDash([7, 9]);
      ctx.strokeStyle = 'rgba(253,230,138,0.18)';
      ctx.beginPath();
      ctx.moveTo(16, ASTRO_Y);
      ctx.lineTo(ARENA_W - 16, ASTRO_Y);
      ctx.stroke();
      ctx.restore();

      // Líneas de zona de trampolines (arriba y abajo)
      ctx.strokeStyle = `${colorRival}38`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(16, PADDLE_Y_TOP + 20);
      ctx.lineTo(ARENA_W - 16, PADDLE_Y_TOP + 20);
      ctx.stroke();

      ctx.strokeStyle = `${colorHumano}38`;
      ctx.beginPath();
      ctx.moveTo(16, PADDLE_Y_BOTTOM - 20);
      ctx.lineTo(ARENA_W - 16, PADDLE_Y_BOTTOM - 20);
      ctx.stroke();

      // Obstáculos
      for (const o of g.obstacles) {
        if (o.hp <= 0) continue;
        ctx.save();
        ctx.translate(o.x, o.y);
        if (o.angle) ctx.rotate(o.angle);
        const rx = -o.w / 2;
        const ry = -o.h / 2;

        if (o.kind === 'muralla_aliada' && o.duenoMuralla !== undefined) {
          const mc = o.duenoMuralla === 0 ? colorHumano : colorRival;
          const ms = o.duenoMuralla === 0 ? colorHumanoSoft : colorRivalSoft;
          ctx.shadowColor = mc;
          ctx.shadowBlur = 14;
          const mg = ctx.createLinearGradient(rx, ry, rx + o.w, ry + o.h);
          mg.addColorStop(0, o.hitFlash > 0.25 ? '#ffffff' : ms);
          mg.addColorStop(0.55, mc);
          mg.addColorStop(1, o.duenoMuralla === 0 ? '#92400e' : '#075985');
          ctx.fillStyle = mg;
          ctx.beginPath();
          ctx.roundRect(rx, ry, o.w, o.h, 5);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        } else if (o.kind === 'maldicion') {
          const pulseM = 0.72 + Math.sin(g.time * 5 + o.id) * 0.28;
          ctx.shadowColor = '#a855f7';
          ctx.shadowBlur = 14 * pulseM;
          const cg = ctx.createLinearGradient(rx, ry, rx + o.w, ry + o.h);
          cg.addColorStop(0, '#f5d0fe');
          cg.addColorStop(0.45, '#9333ea');
          cg.addColorStop(1, '#3b0764');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.roundRect(rx, ry, o.w, o.h, 6);
          ctx.fill();
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Runa de maldición en el centro
          ctx.fillStyle = '#fff1f2';
          ctx.beginPath();
          ctx.moveTo(0, -5);
          ctx.lineTo(5, 0);
          ctx.lineTo(0, 5);
          ctx.lineTo(-5, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          const isCristal = o.kind === 'cristal';
          const og = ctx.createLinearGradient(rx, ry, rx + o.w, ry + o.h);
          if (o.hitFlash > 0.2) {
            og.addColorStop(0, '#ffffff');
            og.addColorStop(1, '#fef08a');
          } else if (isCristal) {
            og.addColorStop(0, '#e0f2fe');
            og.addColorStop(0.55, '#38bdf8');
            og.addColorStop(1, '#1e3a8a');
          } else {
            og.addColorStop(0, '#fde68a');
            og.addColorStop(0.55, '#b45309');
            og.addColorStop(1, '#451a03');
          }
          ctx.shadowColor = isCristal ? '#38bdf8' : '#f59e0b';
          ctx.shadowBlur = o.hp === o.maxHp ? 10 : 5;
          ctx.fillStyle = og;
          ctx.beginPath();
          ctx.roundRect(rx, ry, o.w, o.h, 6);
          ctx.fill();
          ctx.strokeStyle = o.hp < o.maxHp ? '#ffffff' : 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Astro central y trampolines
      drawAstroCore();
      drawPaddle(0);
      drawPaddle(1);

      // Niebla del eclipse si esa maldición está activa
      if (g.curse?.id === 'niebla_eclipse') {
        const fog = ctx.createLinearGradient(0, ASTRO_Y - 125, 0, ASTRO_Y + 125);
        fog.addColorStop(0, 'rgba(24, 10, 44, 0)');
        fog.addColorStop(0.5, 'rgba(24, 10, 44, 0.78)');
        fog.addColorStop(1, 'rgba(24, 10, 44, 0)');
        ctx.fillStyle = fog;
        ctx.fillRect(14, ASTRO_Y - 125, ARENA_W - 28, 250);
      }

      // Estrellas en vuelo con estela del color de su dueño
      for (const s of g.stars) {
        const col = s.owner === 0 ? colorHumano : colorRival;
        const soft = s.owner === 0 ? colorHumanoSoft : colorRivalSoft;

        for (let t = 0; t < s.trail.length; t++) {
          const pt = s.trail[t];
          const frac = (t + 1) / s.trail.length;
          ctx.fillStyle = pt.cometa ? '#fde047' : pt.owner === 0 ? colorHumano : colorRival;
          ctx.globalAlpha = frac * (pt.cometa ? 0.56 : 0.36);
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, STAR_RADIUS * frac * (pt.cometa ? 1.15 : 0.88), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;

        drawStarShape(
          s.x,
          s.y,
          s.cometa ? STAR_RADIUS + 6 : STAR_RADIUS + 2.5,
          s.cometa ? STAR_RADIUS * 0.65 : STAR_RADIUS * 0.52,
          g.time * (s.cometa ? 9 : 4.2),
          s.cometa ? '#ffffff' : soft,
          s.cometa ? '#fde047' : col
        );
      }

      // Partículas
      for (const p of g.particles) {
        ctx.save();
        ctx.globalAlpha = clamp(p.alpha, 0, 1);
        if (p.ring) {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Textos flotantes
      for (const t of g.texts) {
        ctx.save();
        ctx.globalAlpha = clamp(t.life / t.maxLife, 0, 1);
        ctx.font = t.big
          ? '700 20px "Cinzel", Georgia, serif'
          : '700 13.5px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = 'rgba(0,0,0,0.82)';
        ctx.fillText(t.text, t.x + 1.5, t.y + 1.5);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
        ctx.restore();
      }

      if (g.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255,252,235,${g.flashAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, ARENA_W, ARENA_H);
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;
      update(dt);
      draw();
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [colorAstro, colorAstroCore, colorHumano, colorHumanoSoft, colorRival, colorRivalSoft, esSolarAstro, nombreAstro, vidaAstroMax, ventajaEquinoccio]);

  const moverTrampolinDesdePuntero = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return;
    let x = ((clientX - rect.left) / rect.width) * ARENA_W;
    const g = gameRef.current;
    if (g.curse?.id === 'controles_invertidos' && g.curse.afectado === 0) {
      x = ARENA_W - x;
    }
    g.paddleTargetX = x;
    g.pointerActive = true;
  };

  const pctAstro = Math.max(0, Math.min(100, (hud.vidaAstro / vidaAstroMax) * 100));
  const ganadorSerie: 0 | 1 =
    victoriasSerie[0] > victoriasSerie[1]
      ? 0
      : victoriasSerie[1] > victoriasSerie[0]
        ? 1
        : ventajaEquinoccio;
  const ganoHumanoSerie = ganadorSerie === 0;
  const danioFinal = danioCastilloPotencial(ganadorSerie);

  const disponiblesVoto = TODOS_PODERES.filter((p) => !poderesElegidos.includes(p));
  const numVoto = poderesElegidos.length + 1;

  const renderOrbesSerie = (wins: number, color: string) => (
    <div className="flex items-center gap-1.5" aria-label={`${wins} de 2 asaltos ganados`}>
      {[0, 1].map((idx) => (
        <span
          key={idx}
          className="w-3 h-3 rounded-full border transition-all"
          style={{
            borderColor: idx < wins ? '#fef08a' : 'rgba(255,255,255,0.28)',
            backgroundColor: idx < wins ? color : 'rgba(255,255,255,0.06)',
            boxShadow: idx < wins ? `0 0 10px ${color}` : 'none',
          }}
        />
      ))}
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col lg:flex-row items-stretch lg:items-center justify-between lg:justify-center gap-2 lg:gap-4 p-2 sm:p-3 bg-[#040610]/96 text-white overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Batalla Astral vertical al mejor de 3"
    >
      {/* CABECERA COMPACTA SOLO MÓVIL/TABLET (sin sobreponerse al lienzo) */}
      <div className="flex lg:hidden items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/12 bg-[#080d1e] shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <img
            src={RETRATO_LIDER_MODAL[rival.lider]}
            alt={rival.lider}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover border"
            style={{ borderColor: colorRival }}
          />
          <div className="min-w-0">
            <div className="text-[11px] font-bold truncate leading-none">{rival.lider}</div>
            <div className="mt-1 flex items-center gap-2">
              {renderOrbesSerie(victoriasSerie[1], colorRival)}
              <span className="text-[11px] tabular-nums" style={{ color: colorRivalSoft }}>
                {hud.golpes1}
              </span>
            </div>
          </div>
        </div>

        <div className="text-center shrink-0">
          <div className="text-[10.5px] font-semibold text-[#fde68a] tabular-nums whitespace-nowrap">
            Asalto {numeroAsalto}/3 · {nombreAstro} {hud.vidaAstro}/{vidaAstroMax}
          </div>
          <div className="mt-1 h-1.5 w-28 mx-auto rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full transition-all duration-150"
              style={{
                width: `${pctAstro}%`,
                background: esSolarAstro
                  ? 'linear-gradient(90deg, #f59e0b, #fef08a)'
                  : 'linear-gradient(90deg, #3b82f6, #e0f2fe)',
              }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0 text-right">
            <div className="text-[11px] font-bold truncate leading-none">{humano.lider}</div>
            <div className="mt-1 flex items-center justify-end gap-2">
              <span className="text-[11px] tabular-nums" style={{ color: colorHumanoSoft }}>
                {hud.golpes0}
              </span>
              {renderOrbesSerie(victoriasSerie[0], colorHumano)}
            </div>
          </div>
          <img
            src={RETRATO_LIDER_MODAL[humano.lider]}
            alt={humano.lider}
            referrerPolicy="no-referrer"
            className="w-7 h-7 rounded-full object-cover border"
            style={{ borderColor: colorHumano }}
          />
        </div>
      </div>

      {/* PANEL IZQUIERDO ESCRITORIO: Rival + Astro + Maldiciones */}
      <aside className="hidden lg:flex flex-col justify-between w-[238px] xl:w-[264px] h-[min(92dvh,860px)] rounded-2xl border border-[#fde68a]/25 bg-[#080d1e]/95 p-4 shrink-0">
        <div className="space-y-4">
          <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
            Batalla Astral · Mejor de 3
          </div>

          <div className="flex items-center gap-3 pb-3 border-b border-white/10">
            <img
              src={RETRATO_LIDER_MODAL[rival.lider]}
              alt={rival.lider}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-2 shrink-0"
              style={{ borderColor: colorRival }}
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold truncate">{rival.lider}</div>
              <div className="text-xs text-slate-400">Rival · Arriba</div>
              <div className="mt-1.5 flex items-center gap-2">
                {renderOrbesSerie(victoriasSerie[1], colorRival)}
                <span className="text-[11px] text-slate-300 tabular-nums">
                  {victoriasSerie[1]}/2 asaltos
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-400">Impactos de {rival.lider}</div>
            <div
              className="font-display text-4xl font-bold tabular-nums leading-tight"
              style={{ color: colorRivalSoft }}
            >
              {hud.golpes1}
            </div>
          </div>

          <div className="pt-3 border-t border-white/10">
            <div className="flex items-center justify-between text-xs font-semibold text-[#fde68a] tabular-nums">
              <span>{nombreAstro} central</span>
              <span>
                {hud.vidaAstro} / {vidaAstroMax} PV
              </span>
            </div>
            <div className="mt-2 h-2.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full transition-all duration-150"
                style={{
                  width: `${pctAstro}%`,
                  background: esSolarAstro
                    ? 'linear-gradient(90deg, #f59e0b, #fef08a)'
                    : 'linear-gradient(90deg, #3b82f6, #e0f2fe)',
                }}
              />
            </div>
            <div className="mt-2 text-[11px] text-slate-400 tabular-nums">
              Asalto {numeroAsalto} · {hud.obstaculosRestantes} obst. · {hud.obstaculosRotos} rotos
            </div>
          </div>

          {hud.maldicionActiva && (
            <div className="rounded-xl border border-[#e879f9]/55 bg-[#3b0764]/45 p-3">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#f5d0fe]">
                <Skull className="w-4 h-4 text-[#f43f5e]" />
                {MALDICION_LABEL[hud.maldicionActiva.id]}
              </div>
              <div className="mt-1 text-[11px] text-[#fae8ff]/80 tabular-nums">
                {hud.maldicionActiva.afectado === 0
                  ? 'Afecta tus controles'
                  : hud.maldicionActiva.afectado === 1
                    ? 'Afecta al rival'
                    : 'Afecta la arena'}{' '}
                · {hud.maldicionActiva.tiempo.toFixed(1)}s
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-[#f43f5e]"
                  style={{
                    width: `${(hud.maldicionActiva.tiempo / hud.maldicionActiva.maxTiempo) * 100}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1.5">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
            <AlertTriangle className="w-3.5 h-3.5 text-[#e879f9]" />
            Obstáculos morados
          </div>
          <p className="leading-snug">
            Contienen maldiciones de entorno (controles invertidos, niebla o tormenta veloz).
          </p>
        </div>
      </aside>

      {/* LIENZO VERTICAL CENTRAL */}
      <div
        className="relative flex-1 lg:flex-none min-h-0 flex items-center justify-center lg:h-[min(92dvh,860px)] aspect-[540/880] max-w-full mx-auto rounded-2xl border border-[#fde68a]/40 bg-[#040611] shadow-[0_24px_80px_rgba(0,0,0,0.85)] overflow-hidden select-none"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          if (etapaRef.current === 'JUGANDO') moverTrampolinDesdePuntero(e.clientX);
        }}
        onPointerMove={(e) => {
          if (etapaRef.current === 'JUGANDO') moverTrampolinDesdePuntero(e.clientX);
        }}
      >
        <canvas
          ref={canvasRef}
          className="w-full h-full block cursor-ew-resize"
          aria-label={`Arena astral vertical contra ${rival.lider}`}
        />

        {/* Alerta compacta de maldición solo en móvil */}
        {hud.maldicionActiva && etapa === 'JUGANDO' && (
          <div className="lg:hidden absolute top-2 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full border border-[#f43f5e]/70 bg-[#3b0764]/90 text-[#fae8ff] text-[11px] font-semibold whitespace-nowrap tabular-nums">
            {MALDICION_LABEL[hud.maldicionActiva.id]} · {hud.maldicionActiva.tiempo.toFixed(1)}s
          </div>
        )}

        {/* ETAPA 1: VOTACIÓN DE 2 DE LOS 4 PODERES */}
        {etapa === 'VOTACION' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040611]/78 p-4 overflow-y-auto">
            <div className="w-full max-w-[400px] rounded-2xl border border-[#fde68a]/45 bg-[#080d20]/96 p-5 text-center shadow-2xl">
              <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
                Votación de poderes · {numVoto} de 2
              </div>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold text-white">
                Elige el poder {numVoto}
              </h2>
              <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                1 uso por poder en cada duelo. Si votan distinto se decide en el{' '}
                <strong className="text-[#fde68a]">Duelo de Estrella Sol y Luna</strong>.
              </p>

              {votoActual ? (
                <div className="mt-5 py-4 px-3 rounded-xl border border-[#fde68a]/35 bg-white/5 space-y-2">
                  <div className="text-xs text-slate-300">
                    Tú: <strong className="text-white">{votoActual.humano === 'aleatorio' ? 'Aleatorio' : PODERES[votoActual.humano].nombre}</strong>
                    {' · '}
                    {rival.lider}: <strong className="text-white">{votoActual.rival === 'aleatorio' ? 'Aleatorio' : PODERES[votoActual.rival].nombre}</strong>
                  </div>
                  <div className="text-sm font-semibold text-[#fde68a]">{votoActual.resultadoMsg}</div>
                </div>
              ) : (
                <>
                  <div className="mt-4 grid grid-cols-1 gap-2">
                    {disponiblesVoto.map((pid) => {
                      const p = PODERES[pid];
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => votarPoder(pid)}
                          className="flex items-start gap-3 text-left p-3 rounded-xl border transition-colors hover:brightness-125 cursor-pointer"
                          style={{ borderColor: p.border, backgroundColor: p.bg }}
                        >
                          <span className="mt-0.5 shrink-0" style={{ color: p.accent }}>
                            <PowerIcon id={pid} className="w-5 h-5" />
                          </span>
                          <span className="min-w-0">
                            <span className="block text-sm font-bold text-white">{p.nombre}</span>
                            <span className="block text-[11px] text-slate-200/85 leading-snug mt-0.5">
                              {p.resumen}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => votarPoder('aleatorio')}
                    className="mt-3 w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl border border-white/25 bg-white/10 hover:bg-white/18 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" />
                    Votar aleatorio (sin duelo)
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {/* ETAPA 2: DUELO DE ESTRELLA SOL Y LUNA */}
        {etapa === 'DUELO_VOTO' && votoActual && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040611]/82 p-4">
            <div className="w-full max-w-[400px] rounded-2xl border border-[#fde68a]/55 bg-[#080d20]/96 p-5 text-center shadow-2xl">
              <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
                Votos distintos · Desempate
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Estrella Sol y Luna
              </h2>

              <div className="mt-4 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 text-[#fde68a] font-semibold">
                  <Sun className="w-4 h-4" />
                  {votoActual.humano !== 'aleatorio' ? PODERES[votoActual.humano].nombre : ''}
                </div>
                <span className="text-slate-400">vs</span>
                <div className="flex items-center gap-1.5 text-[#7dd3fc] font-semibold">
                  {votoActual.rival !== 'aleatorio' ? PODERES[votoActual.rival].nombre : ''}
                  <Moon className="w-4 h-4" />
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-300">
                Detén la estrella dentro de la <strong className="text-[#fde68a]">zona dorada central</strong> para imponer tu poder.
              </p>

              <div className="mt-4 relative h-8 rounded-full bg-[#0f172a] border border-white/20 overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 bg-[#f59e0b]/40 border-x border-[#fde047]"
                  style={{ left: '34%', width: '32%' }}
                />
                <div
                  className="absolute top-1 bottom-1 w-3 rounded-full bg-white shadow-[0_0_16px_#fef08a] -translate-x-1/2"
                  style={{ left: `${dueloPos}%` }}
                />
              </div>

              {dueloResultado ? (
                <div className="mt-4 text-sm font-bold text-[#fde68a]">{dueloResultado}</div>
              ) : (
                <button
                  type="button"
                  onClick={resolverDueloEstrella}
                  className="mt-5 w-full inline-flex items-center justify-center gap-2 py-2.5 px-6 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#140a02] font-display text-sm font-bold transition-colors cursor-pointer"
                >
                  <Star className="w-4 h-4 fill-current" />
                  ¡Detener estrella! (Espacio)
                </button>
              )}
            </div>
          </div>
        )}

        {/* ETAPA 3: RESUMEN DE PODERES Y COMIENZO */}
        {etapa === 'RESUMEN_PODERES' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040611]/76 p-4">
            <div className="w-full max-w-[390px] rounded-2xl border border-[#fde68a]/50 bg-[#080d20]/96 p-5 text-center shadow-2xl">
              <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
                Serie al mejor de 3 · Poderes activos
              </div>
              <h2 className="mt-1 font-display text-2xl font-bold text-white">
                Rompe el {nombreAstro}
              </h2>

              <div className="mt-4 grid grid-cols-2 gap-2.5 text-left">
                {poderesElegidos.map((pid, idx) => {
                  const p = PODERES[pid];
                  return (
                    <div
                      key={pid}
                      className="rounded-xl border p-3"
                      style={{ borderColor: p.border, backgroundColor: p.bg }}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: p.accent }}>
                        <PowerIcon id={pid} className="w-4 h-4" />
                        {p.nombre}
                      </div>
                      <div className="mt-1 text-[10.5px] text-slate-200/85 leading-snug">
                        Tecla {idx === 0 ? 'Q' : 'E'} · 1 uso por duelo
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="mt-3 text-xs text-slate-300 leading-relaxed">
                Mueve tu trampolín con ratón, dedo o <strong className="text-white">A/D</strong>.
                Gana quien logre más impactos antes de que explote el {nombreAstro}.
              </p>

              <button
                type="button"
                onClick={() => prepararAsalto(1, ventajaEquinoccio)}
                className="mt-5 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#140a02] font-display text-sm font-bold transition-colors cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                Iniciar Asalto 1
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 4: RESULTADO DE ASALTO */}
        {etapa === 'RESULTADO_ASALTO' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040611]/78 p-4">
            <div className="w-full max-w-[390px] rounded-2xl border border-[#fde68a]/55 bg-[#080d20]/96 p-5 text-center shadow-2xl">
              <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
                Fin del Asalto {numeroAsalto} · Serie {victoriasSerie[0]}-{victoriasSerie[1]}
              </div>
              <h2
                className={`mt-1 font-display text-2xl font-bold ${
                  totalesSerie.ultimoGanadorAsalto === 0 ? 'text-[#fef08a]' : 'text-[#fb7185]'
                }`}
              >
                {totalesSerie.ultimoGanadorAsalto === 0
                  ? `Punto para ${humano.lider}`
                  : `Punto para ${rival.lider}`}
              </h2>

              <div className="mt-4 grid grid-cols-2 gap-3 py-3 border-y border-white/12">
                <div>
                  <div className="text-xs text-slate-400">{humano.lider}</div>
                  <div
                    className="font-display text-3xl font-bold tabular-nums"
                    style={{ color: colorHumanoSoft }}
                  >
                    {totalesSerie.golpesAsalto0}
                  </div>
                  <div className="text-[10.5px] text-slate-400">impactos</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{rival.lider}</div>
                  <div
                    className="font-display text-3xl font-bold tabular-nums"
                    style={{ color: colorRivalSoft }}
                  >
                    {totalesSerie.golpesAsalto1}
                  </div>
                  <div className="text-[10.5px] text-slate-400">impactos</div>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-300">
                Los poderes se recargan para el siguiente duelo (1 uso cada uno).
              </p>

              <button
                type="button"
                onClick={() =>
                  prepararAsalto(
                    numeroAsalto + 1,
                    totalesSerie.ultimoGanadorAsalto === 0 ? 1 : 0
                  )
                }
                className="mt-5 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#140a02] font-display text-sm font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Siguiente asalto ({numeroAsalto + 1})
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 5: RESULTADO FINAL DE LA SERIE */}
        {etapa === 'RESULTADO_FINAL' && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040611]/82 p-4">
            <div className="w-full max-w-[400px] rounded-2xl border border-[#fde68a]/60 bg-[#080d20]/96 p-5 text-center shadow-2xl">
              <div className="text-[11px] font-semibold tracking-wider text-[#fde68a]">
                Serie finalizada · {victoriasSerie[0]} - {victoriasSerie[1]}
              </div>
              <h2
                className={`mt-1 font-display text-2xl sm:text-3xl font-bold ${
                  ganoHumanoSerie ? 'text-[#fef08a]' : 'text-[#fb7185]'
                }`}
              >
                {ganoHumanoSerie ? `Victoria de ${humano.lider}` : `Victoria de ${rival.lider}`}
              </h2>

              <div className="mt-4 grid grid-cols-2 gap-3 py-3 border-y border-white/12">
                <div>
                  <div className="text-xs text-slate-400">{humano.lider} (Tú)</div>
                  <div className="mt-1 flex justify-center">
                    {renderOrbesSerie(victoriasSerie[0], colorHumano)}
                  </div>
                  <div className="mt-1 text-sm font-bold tabular-nums" style={{ color: colorHumanoSoft }}>
                    {totalesSerie.golpes0} impactos
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">{rival.lider} (Rival)</div>
                  <div className="mt-1 flex justify-center">
                    {renderOrbesSerie(victoriasSerie[1], colorRival)}
                  </div>
                  <div className="mt-1 text-sm font-bold tabular-nums" style={{ color: colorRivalSoft }}>
                    {totalesSerie.golpes1} impactos
                  </div>
                </div>
              </div>

              <p className="mt-3 text-sm font-semibold text-[#fde68a]">
                Daño al castillo de {estado.jugadores[ganadorSerie === 0 ? 1 : 0].nombre}: -{danioFinal} PV
              </p>

              <button
                type="button"
                onClick={() =>
                  onFinalizar({
                    golpesHumano: totalesSerie.golpes0,
                    golpesRival: totalesSerie.golpes1,
                    ultimoGolpeador: totalesSerie.ultimoGolpeador,
                    obstaculosRotos: totalesSerie.obstaculosRotos,
                    vidaAstroMax,
                    ganadorSerie,
                    victoriasSerie,
                  })
                }
                className="mt-5 inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-[#f59e0b] hover:bg-[#fbbf24] text-[#140a02] font-display text-sm font-bold transition-colors cursor-pointer"
              >
                Continuar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* PANEL DERECHO ESCRITORIO: Tú + 2 Poderes + Sobrecarga de Cartas */}
      <aside className="hidden lg:flex flex-col justify-between w-[238px] xl:w-[264px] h-[min(92dvh,860px)] rounded-2xl border border-[#fde68a]/25 bg-[#080d1e]/95 p-4 shrink-0">
        <div className="space-y-4">
          <div className="flex items-center gap-3 pb-3 border-b border-white/10">
            <img
              src={RETRATO_LIDER_MODAL[humano.lider]}
              alt={humano.lider}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border-2 shrink-0"
              style={{ borderColor: colorHumano }}
            />
            <div className="min-w-0">
              <div className="font-display text-sm font-bold truncate">{humano.lider}</div>
              <div className="text-xs text-slate-400">Tú · Abajo</div>
              <div className="mt-1.5 flex items-center gap-2">
                {renderOrbesSerie(victoriasSerie[0], colorHumano)}
                <span className="text-[11px] text-slate-300 tabular-nums">
                  {victoriasSerie[0]}/2 asaltos
                </span>
              </div>
            </div>
          </div>

          <div>
            <div className="text-[11px] text-slate-400">Impactos de {humano.lider}</div>
            <div
              className="font-display text-4xl font-bold tabular-nums leading-tight"
              style={{ color: colorHumanoSoft }}
            >
              {hud.golpes0}
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-2">
            <div className="text-[11px] font-semibold tracking-wider text-slate-300">
              Poderes (1 uso por duelo)
            </div>
            {poderesElegidos.length === 0 ? (
              <div className="text-xs text-slate-400">Pendiente de votación…</div>
            ) : (
              poderesElegidos.map((pid, idx) => {
                const p = PODERES[pid];
                const restante = hud.usos0[pid] ?? 0;
                const habilitado = etapa === 'JUGANDO' && restante > 0;
                return (
                  <button
                    key={pid}
                    type="button"
                    disabled={!habilitado}
                    onClick={() => activarPoder(0, pid)}
                    className="w-full text-left rounded-xl border p-3 transition-colors disabled:opacity-40 cursor-pointer"
                    style={{ borderColor: p.border, backgroundColor: p.bg }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex items-center gap-1.5 text-xs font-bold"
                        style={{ color: p.accent }}
                      >
                        <PowerIcon id={pid} className="w-4 h-4" />
                        {p.nombre}
                      </span>
                      <span className="text-[11px] font-semibold text-white/90 tabular-nums">
                        {restante > 0 ? (idx === 0 ? 'Q' : 'E') : 'Usado'}
                      </span>
                    </div>
                    <div className="mt-1 text-[10.5px] text-slate-200/80 leading-snug">
                      {p.resumen}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {(cantAumento > 0 || cantProteccion > 0) && (
            <div className="pt-3 border-t border-white/10 space-y-2">
              <div className="text-[11px] font-semibold text-slate-300">Bonos de mano</div>
              {cantAumento > 0 && (
                <button
                  type="button"
                  disabled={etapa !== 'JUGANDO'}
                  onClick={() => usarSobrecargaCarta('aumento')}
                  className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#fb7185]/60 bg-[#4c0519]/80 hover:bg-[#881337] text-[#ffe4e6] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Zap className="w-3.5 h-3.5 text-[#fda4af]" />
                    Carta +ATQ → Cometa
                  </span>
                  <span className="tabular-nums">×{cantAumento}</span>
                </button>
              )}
              {cantProteccion > 0 && (
                <button
                  type="button"
                  disabled={etapa !== 'JUGANDO'}
                  onClick={() => usarSobrecargaCarta('proteccion')}
                  className="w-full inline-flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#6ee7b7]/55 bg-[#022c22]/85 hover:bg-[#065f46] text-[#d1fae5] text-xs font-semibold disabled:opacity-40 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#6ee7b7]" />
                    Carta Escudo → Tramp.+
                  </span>
                  <span className="tabular-nums">×{cantProteccion}</span>
                </button>
              )}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-white/10 text-[11px] text-slate-400 space-y-1">
          <div>
            Mover: <strong className="text-slate-200">Ratón / dedo / A-D</strong>
          </div>
          <div>
            Poderes: <strong className="text-slate-200">Q / E</strong>
          </div>
          <div className="tabular-nums">
            {hud.escudoTiempo0 > 0
              ? `Trampolín+ activo (${hud.escudoTiempo0.toFixed(1)}s)`
              : hud.cometaListo0
                ? 'Cometa armado'
                : hud.murallasAliadas0 > 0
                  ? `Muralla aliada: ${hud.murallasAliadas0} blq.`
                  : 'Rompe bloques morados con cuidado'}
          </div>
        </div>
      </aside>

      {/* BARRA INFERIOR COMPACTA SOLO MÓVIL/TABLET */}
      <div className="flex lg:hidden items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-white/12 bg-[#080d1e] shrink-0 overflow-x-auto">
        {poderesElegidos.map((pid, idx) => {
          const p = PODERES[pid];
          const restante = hud.usos0[pid] ?? 0;
          return (
            <button
              key={pid}
              type="button"
              disabled={etapa !== 'JUGANDO' || restante <= 0}
              onClick={() => activarPoder(0, pid)}
              className="flex-1 min-w-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold disabled:opacity-40 whitespace-nowrap cursor-pointer"
              style={{ borderColor: p.border, backgroundColor: p.bg, color: p.accent }}
            >
              <PowerIcon id={pid} className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {p.nombre} ({restante > 0 ? (idx === 0 ? 'Q' : 'E') : '0'})
              </span>
            </button>
          );
        })}
        {cantAumento > 0 && (
          <button
            type="button"
            disabled={etapa !== 'JUGANDO'}
            onClick={() => usarSobrecargaCarta('aumento')}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#fb7185]/60 bg-[#4c0519]/80 text-[#ffe4e6] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Zap className="w-3.5 h-3.5" />+{cantAumento}
          </button>
        )}
        {cantProteccion > 0 && (
          <button
            type="button"
            disabled={etapa !== 'JUGANDO'}
            onClick={() => usarSobrecargaCarta('proteccion')}
            className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#6ee7b7]/55 bg-[#022c22]/85 text-[#d1fae5] text-xs font-semibold disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />+{cantProteccion}
          </button>
        )}
      </div>
    </div>
  );
};
