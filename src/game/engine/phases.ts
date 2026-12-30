import { REGLAS } from '../config';
import {
  CARTAS,
  NATURALEZA_LIDER,
  PPT_VENCE_A,
  PREMIOS_EQUINOCCIO,
  SIGNOS_EQUINOCCIO,
  SIGNOS_PPT,
  SIGNO_VENCE_A,
  cartasElegiblesParaMazo,
  nombreCarta,
} from '../data/cards';
import { TALISMANES } from '../data/talismans';
import { EstadoJugador, EstadoPartida, IdCarta, SignoEquinoccio, SignoPpt } from '../types';
import { descartarCarta, elegirTalisman } from './actions';
import {
  aplicarPasivoCancer,
  avanzarArmadoCatapultas,
  dispararTorresAutomaticas,
  quitarBonoCoberturaGuardian,
} from './combat';
import {
  agregarBonoSiCabe,
  bonoFaseDeLider,
  cartasSobrantes,
  esDia,
  estadisticasLiderActual,
  mezclar,
  nombreFase,
  registrar,
  rivalDe,
  robarCarta,
  sortearResidentes,
  talismanesDisponibles,
} from './state';

/** Comienza una nueva ronda: entrega horas, cartas, tributo y aplica pasivo de Cáncer. */
export function iniciarRonda(estado: EstadoPartida): void {
  estado.paso = [false, false];

  for (const jugador of estado.jugadores) {
    jugador.bonosUsadosRonda = 0;
    jugador.primerAtaqueAriesUsado = false;
    jugador.horas = Math.min(REGLAS.horasMaximas, jugador.horas + REGLAS.horasPorRonda);

    for (const def of jugador.defensas) {
      def.inmune = false;
    }

    robarCarta(jugador);
    if (jugador.talismanActivo) {
      agregarBonoSiCabe(jugador, TALISMANES[jugador.talismanActivo].tributoPorTurno);
    }
    aplicarPasivoCancer(estado, jugador);
  }

  // La IA elige su talismán automáticamente al inicio de la fase.
  const rival = estado.jugadores[1];
  if (!rival.talismanActivo) {
    const opciones = talismanesDisponibles(rival);
    if (opciones.length > 0) {
      elegirTalisman(estado, rival, mezclar(opciones)[0]);
    }
  }

  // Si el humano aún no tiene talismán para esta fase, se abre el selector.
  const humano = estado.jugadores[0];
  if (!humano.talismanActivo) {
    estado.subfase = 'ELEGIR_TALISMAN';
    estado.activo = 0;
    return;
  }

  // Si el humano supera 8 cartas, debe descartar antes de jugar.
  estado.activo = estado.primeroEnFase;
  estado.subfase = cartasSobrantes(humano) > 0 ? 'DESCARTE' : 'JUGANDO';
}

/** Avanza el turno alternado tras una acción con coste o un pase. */
export function avanzarTurno(estado: EstadoPartida): void {
  if (estado.subfase === 'FIN') return;

  estado.turnoSeq += 1;
  const prevActivo = estado.activo;
  const otro: 0 | 1 = estado.activo === 0 ? 1 : 0;
  if (!estado.paso[otro]) {
    estado.activo = otro;
  } else if (estado.paso[estado.activo]) {
    finalizarRonda(estado);
    return;
  }

  const humano = estado.jugadores[0];
  if (cartasSobrantes(humano) > 0 && estado.subfase === 'JUGANDO' && estado.activo === 0) {
    estado.subfase = 'DESCARTE';
  } else if (estado.subfase === 'JUGANDO') {
    const jugadorActivo = estado.jugadores[estado.activo];
    if (estado.activo !== prevActivo) {
      avanzarArmadoCatapultas(estado, jugadorActivo);
    }
    // Disparo automático sin coste de torres operativas al enemigo en su carril y territorio
    dispararTorresAutomaticas(estado, jugadorActivo);
  }
}

/** El jugador actual pasa por el resto de la ronda. */
export function pasarRonda(estado: EstadoPartida, jugador: EstadoJugador): void {
  if (estado.subfase !== 'JUGANDO') return;
  estado.paso[jugador.indice] = true;
  registrar(estado, `${jugador.nombre} pasa en esta ronda.`);
  avanzarTurno(estado);
}

/** Cierra la ronda actual, despierta unidades y dispara Equinoccio al final de la ronda 3. */
export function finalizarRonda(estado: EstadoPartida): void {
  for (const jugador of estado.jugadores) {
    for (const sol of jugador.soldados) {
      if (estado.ronda === 0) {
        sol.mantoTrascender = 0;
      }
      sol.atacoEstaRonda = false;
      sol.bonusAtaque = 0;
      if (sol.turnosDormido > 0) {
        sol.turnosDormido -= 1;
      }
    }
    for (const def of jugador.defensas) {
      def.atacoEstaRonda = false;
      def.bonusAtaque = 0;
      if (def.turnosDormido > 0) {
        def.turnosDormido -= 1;
      }
    }
    avanzarArmadoCatapultas(estado, jugador);
  }

  estado.ronda += 1;
  if (estado.ronda >= REGLAS.rondasPorFase) {
    estado.ronda = 0;
    estado.subfase = 'EQUINOCCIO';
    estado.ultimoEquinoccio = null;
    estado.opcionesEquinoccio = prepararOpcionesEquinoccio(estado);
    registrar(estado, '¡Llega el Equinoccio! Elige 1 carta extra entre 2 (sin cartas de bonificación).');
    return;
  }

  iniciarRonda(estado);
}

/** Sortea 2 cartas distintas (excluyendo bonificaciones) para el premio de Equinoccio. */
function prepararOpcionesEquinoccio(estado: EstadoPartida): IdCarta[] {
  const humano = estado.jugadores[0];
  const nat = NATURALEZA_LIDER[humano.lider];
  const unicasMazo = [...new Set(humano.mazo.filter((id) => CARTAS[id].tipo !== 'tributo'))];
  const pool =
    unicasMazo.length >= 2
      ? unicasMazo
      : [...new Set(cartasElegiblesParaMazo(nat).filter((id) => CARTAS[id].tipo !== 'tributo'))];
  return mezclar(pool).slice(0, 2);
}

/** Determina si una unidad ya posee habilidades activas/especiales de base (para evolución al Trascender). */
function tieneHabilidadesBase(id: IdCarta): boolean {
  return (
    id === 'orin' ||
    id === 'resucitadora' ||
    id === 'lancero' ||
    id === 'helia' ||
    id === 'brisol' ||
    id === 'nyra' ||
    id === 'lunet'
  );
}

/** Ejecuta el cambio de fase (Trascender con evolución, regreso a la mano, reinicio de horas y edificios). */
export function cambiarDeFase(estado: EstadoPartida): void {
  for (const jugador of estado.jugadores) {
    const nat = NATURALEZA_LIDER[jugador.lider];
    const sobrevivientes = [];
    for (const sol of jugador.soldados) {
      if (sol.trasciende) {
        const yaTeniaHabilidad = tieneHabilidadesBase(sol.id) || Boolean(sol.trascendida);
        const nuevoPvMax = sol.pvMaxBase + 2;
        const nuevoPv = Math.min(nuevoPvMax, sol.pv + 2);
        const nuevoBonusAtqPerm =
          (sol.bonusAtqPermanente ?? 0) + (yaTeniaHabilidad ? 2 : 0);
        const trasciendeSol = {
          ...sol,
          pvMaxBase: nuevoPvMax,
          pv: nuevoPv,
          bonusAtaque: 0,
          bonusAtqPermanente: nuevoBonusAtqPerm,
          atacoEstaRonda: false,
          turnosDormido: 0,
          trasciende: false,
          trascendida: true,
          avanzado: false,
          prestandoEscudoUid: undefined,
          escudoPrestado: 0,
          escudoPrestadoDeUid: undefined,
          mantoTrascender: REGLAS.escudoTrascender,
          animacion: 'entra' as const,
        };
        quitarBonoCoberturaGuardian(trasciendeSol);
        sobrevivientes.push(trasciendeSol);
        const nom = sol.nombrePropio ?? nombreCarta(sol.id, nat);
        const descEvo =
          !sol.trascendida && sol.id === 'campeon'
            ? '+2 PV y desbloquea Estocada Perforante (3 y 2 de daño en el carril)'
            : !sol.trascendida && sol.id === 'guardian'
              ? '+2 PV y desbloquea Atraer (obliga a un enemigo a atacarlo)'
              : '+2 PV y +2 ATQ permanentes';
        registrar(
          estado,
          `✦ ${nom} de ${jugador.nombre} trasciende y evoluciona: ${descEvo} (escudo ${REGLAS.escudoTrascender}).`
        );
      } else {
        jugador.mano.push(sol.id);
      }
    }

    // Ajusta defensas si perdieron el bono de Tauro.
    if (jugador.talismanActivo === 'Tauro') {
      for (const def of jugador.defensas) {
        def.pv = Math.min(def.pv, def.pvMaxBase);
      }
    }
    for (const def of jugador.defensas) {
      def.inmune = false;
    }

    jugador.soldados = sobrevivientes;
    jugador.talismanActivo = null;
    jugador.horas = 0;
    jugador.habilidadPrestada = null;
    jugador.bonosUsadosRonda = 0;
    jugador.primerAtaqueAriesUsado = false;
    jugador.escudoLider = 0;
    jugador.bonusLider = 0;

    // La IA descarta exceso de mano al cambiar de fase.
    if (jugador.indice === 1) {
      while (cartasSobrantes(jugador) > 0) {
        const tributos = jugador.mano.filter((id) => CARTAS[id].tipo === 'tributo').length;
        let idx = tributos > 3 ? jugador.mano.findIndex((id) => CARTAS[id].tipo === 'tributo') : 0;
        if (tributos <= 3) {
          let mayorCoste = -1;
          jugador.mano.forEach((id, i) => {
            if (CARTAS[id].coste > mayorCoste) {
              mayorCoste = CARTAS[id].coste;
              idx = i;
            }
          });
        }
        descartarCarta(estado, jugador, idx);
      }
    }
  }

  estado.fase += 1;
  sortearResidentes(estado);
  estado.activo = estado.primeroEnFase;
  registrar(estado, `Cambio de fase: ${nombreFase(estado)}.`);
}

/** Elige 1 de las 2 cartas extra del Equinoccio (sin bonus) e inicia directamente la Batalla Astral. */
export function elegirCartaEquinoccio(
  estado: EstadoPartida,
  idElegida: IdCarta
): boolean {
  if (estado.subfase !== 'EQUINOCCIO') return false;
  if (CARTAS[idElegida].tipo === 'tributo') return false;
  const opciones = estado.opcionesEquinoccio ?? [];
  if (opciones.length > 0 && !opciones.includes(idElegida)) return false;

  const humano = estado.jugadores[0];
  const rival = estado.jugadores[1];

  // Entrega la carta elegida al humano (la saca de su mazo si sigue ahí)
  const idxMazoH = humano.mazo.indexOf(idElegida);
  if (idxMazoH >= 0) humano.mazo.splice(idxMazoH, 1);
  humano.mano.push(idElegida);

  // El rival también recibe 1 carta extra no-bonus aleatoria de su mazo
  const noBonusRival = rival.mazo.filter((id) => CARTAS[id].tipo !== 'tributo');
  if (noBonusRival.length > 0) {
    const elegidaRival = mezclar(noBonusRival)[0];
    const idxR = rival.mazo.indexOf(elegidaRival);
    if (idxR >= 0) rival.mazo.splice(idxR, 1);
    rival.mano.push(elegidaRival);
  }

  const natH = NATURALEZA_LIDER[humano.lider];
  const msg = `Eliges ${nombreCarta(idElegida, natH)} como carta extra del Equinoccio. ¡Comienza la Batalla Astral!`;
  estado.ultimoEquinoccio = msg;
  estado.opcionesEquinoccio = undefined;
  registrar(estado, `Equinoccio: ${msg}`);

  const { pv } = estadisticasLiderActual(estado);
  estado.subfase = 'BATALLA_CIELO';
  const vidaAstroMax = REGLAS.vidaAstroBase + estado.fase * REGLAS.vidaAstroPorFase;
  estado.batalla = {
    turno: estado.primeroEnFase,
    pvLideres: [pv, pv],
    ultimoGolpe: msg,
    turnosTranscurridos: 0,
    esperandoPpt: false,
    ultimoPpt: null,
    ultimoEvento: null,
    vidaAstroMax,
    golpesAstro: [0, 0],
    obstaculosRotos: 0,
  };
  for (const j of estado.jugadores) {
    j.bonosUsadosRonda = 0;
    j.bonusLider = 0;
    j.escudoLider = 0;
  }
  return true;
}

/** Resuelve una ronda de Equinoccio legacy (Sol > Estrella > Luna > Sol). */
export function resolverEquinoccio(
  estado: EstadoPartida,
  signoHumano: SignoEquinoccio
): 'empate' | 'humano' | 'rival' {
  const signoRival = mezclar(SIGNOS_EQUINOCCIO)[0];

  if (signoHumano === signoRival) {
    const msg = `Empate (${signoHumano} contra ${signoRival}). Elige otra vez.`;
    estado.ultimoEquinoccio = msg;
    registrar(estado, `Equinoccio: ${msg}`);
    return 'empate';
  }

  const ganaHumano = SIGNO_VENCE_A[signoHumano] === signoRival;
  const ganador = ganaHumano ? estado.jugadores[0] : estado.jugadores[1];
  const msg = `${signoHumano} contra ${signoRival}. ${ganaHumano ? 'Ganas tú y golpeas primero.' : 'Gana el rival y golpea primero.'}`;
  estado.ultimoEquinoccio = msg;
  registrar(estado, `Equinoccio: ${msg}`);

  for (const premio of PREMIOS_EQUINOCCIO[ganador.lider]) {
    agregarBonoSiCabe(ganador, premio);
  }

  const { pv } = estadisticasLiderActual(estado);
  estado.subfase = 'BATALLA_CIELO';
  const vidaAstroMax = REGLAS.vidaAstroBase + estado.fase * REGLAS.vidaAstroPorFase;
  estado.batalla = {
    turno: ganador.indice,
    pvLideres: [pv, pv],
    ultimoGolpe: msg,
    turnosTranscurridos: 0,
    esperandoPpt: false,
    ultimoPpt: null,
    ultimoEvento: null,
    vidaAstroMax,
    golpesAstro: [0, 0],
    obstaculosRotos: 0,
  };
  for (const j of estado.jugadores) {
    j.bonosUsadosRonda = 0;
    j.bonusLider = 0;
    j.escudoLider = 0;
  }

  return ganaHumano ? 'humano' : 'rival';
}

/** Vida total del Sol o Luna central en la Batalla Astral según la fase. */
export function vidaAstroBatalla(estado: EstadoPartida): number {
  return REGLAS.vidaAstroBase + estado.fase * REGLAS.vidaAstroPorFase;
}

/** Daño del duelo de Piedra, Papel o Tijera en la Batalla Astral (legacy). */
export function danioPptBatallaCielo(estado: EstadoPartida): number {
  return Math.max(1, REGLAS.danioPptBatallaCieloBase + estado.fase);
}

/** Ataque efectivo del líder en la Batalla Astral (no aplica bono de defensa). */
export function ataqueLiderActual(estado: EstadoPartida, jugador: EstadoJugador): number {
  return estadisticasLiderActual(estado).ataque + jugador.bonusLider + bonoFaseDeLider(estado, jugador);
}

/** Juega una carta gratuita de ataque o protección sobre el líder en el cielo. */
export function usarCartaEnBatallaCielo(
  estado: EstadoPartida,
  jugador: EstadoJugador,
  id: IdCarta
): boolean {
  if (
    estado.subfase !== 'BATALLA_CIELO' ||
    !estado.batalla ||
    estado.batalla.turno !== jugador.indice ||
    jugador.bonosUsadosRonda >= REGLAS.maxBonosCieloPorTurno
  ) {
    return false;
  }

  const idx = jugador.mano.indexOf(id);
  if (idx < 0) return false;

  if (id === 'aumento') {
    jugador.bonusLider += REGLAS.valorAumento;
  } else if (id === 'proteccion') {
    jugador.escudoLider += REGLAS.valorProteccion;
  } else {
    return false;
  }

  jugador.mano.splice(idx, 1);
  jugador.bonosUsadosRonda += 1;
  estado.contadorUid += 1;
  const texto = `${jugador.nombre} juega ${CARTAS[id].nombre} en su líder.`;
  estado.batalla.ultimoGolpe = texto;
  estado.batalla.ultimoEvento = {
    uid: estado.contadorUid,
    tipo: id === 'aumento' ? 'buff_atq' : 'buff_esc',
    atacante: jugador.indice,
    texto,
  };
  registrar(estado, texto);
  return true;
}

/** Ejecuta el golpe de un líder contra el líder rival o una de sus defensas operativas. */
export function golpearEnCielo(
  estado: EstadoPartida,
  atacante: EstadoJugador,
  objetivo: 'lider' | string
): boolean {
  const batalla = estado.batalla;
  if (
    estado.subfase !== 'BATALLA_CIELO' ||
    !batalla ||
    batalla.esperandoPpt ||
    batalla.turno !== atacante.indice
  ) {
    return false;
  }

  const defensor = rivalDe(estado, atacante);
  const danioBase = ataqueLiderActual(estado, atacante);
  estado.contadorUid += 1;

  if (objetivo === 'lider') {
    let danio = danioBase;
    if (defensor.escudoLider > 0) {
      const absorbido = Math.min(danio, defensor.escudoLider);
      defensor.escudoLider -= absorbido;
      danio -= absorbido;
    }
    batalla.pvLideres[defensor.indice] = Math.max(0, batalla.pvLideres[defensor.indice] - danio);
    const msg = `${atacante.lider} desata un golpe astral (${danio} daño a ${defensor.lider}).`;
    batalla.ultimoGolpe = msg;
    batalla.ultimoEvento = {
      uid: estado.contadorUid,
      tipo: 'golpe',
      atacante: atacante.indice,
      objetivo: defensor.indice,
      danio,
      texto: msg,
    };
    registrar(estado, msg);
  } else {
    const def = defensor.defensas.find((d) => d.uid === objetivo && d.pv > 0);
    if (!def) return false;
    def.pv = Math.max(0, def.pv - danioBase);
    const msg = `${atacante.lider} golpea ${CARTAS[def.id].nombre} (${danioBase} daño).`;
    batalla.ultimoGolpe = msg;
    batalla.ultimoEvento = {
      uid: estado.contadorUid,
      tipo: 'defensa',
      atacante: atacante.indice,
      objetivo: defensor.indice,
      danio: danioBase,
      texto: msg,
    };
    registrar(estado, msg);
  }

  atacante.bonusLider = 0;

  // Si cae un líder, daña directamente el castillo rival (máx. 5) y termina la fase.
  if (batalla.pvLideres[defensor.indice] <= 0) {
    const golpeDirecto = Math.min(
      REGLAS.maxDanioTerritorioLider,
      estadisticasLiderActual(estado).ataque + bonoFaseDeLider(estado, atacante)
    );
    defensor.pv = Math.max(0, defensor.pv - golpeDirecto);
    registrar(
      estado,
      `Cae el líder de ${defensor.nombre}: ${atacante.nombre} inflige ${golpeDirecto} de daño directo al castillo.`
    );
    terminarBatallaYAvanzarFase(estado);
    return true;
  }

  batalla.turno = defensor.indice;
  defensor.bonosUsadosRonda = 0;
  batalla.turnosTranscurridos += 1;

  // Cada 2 turnos en la Batalla Astral se disputa un Piedra, Papel o Tijera (daño gradual al perdedor).
  if (batalla.turnosTranscurridos % 2 === 0) {
    const danioPpt = danioPptBatallaCielo(estado);
    batalla.esperandoPpt = true;
    batalla.ultimoPpt = null;
    registrar(
      estado,
      `¡Duelo de Piedra, Papel o Tijera en la Batalla Astral! (${danioPpt} de daño al perdedor).`
    );
  }
  return true;
}

/** Resuelve el Piedra, Papel o Tijera cada 2 turnos en la Batalla Astral (1 daño en la 1.ª batalla, luego gradual). */
export function resolverPptBatallaCielo(
  estado: EstadoPartida,
  signoHumano: SignoPpt
): 'empate' | 'humano' | 'rival' | null {
  const batalla = estado.batalla;
  if (estado.subfase !== 'BATALLA_CIELO' || !batalla || !batalla.esperandoPpt) {
    return null;
  }

  estado.contadorUid += 1;
  const signoRival = mezclar(SIGNOS_PPT)[0];
  if (signoHumano === signoRival) {
    const msg = `Empate (${signoHumano} contra ${signoRival}). ¡Elige de nuevo!`;
    batalla.ultimoPpt = msg;
    batalla.ultimoEvento = {
      uid: estado.contadorUid,
      tipo: 'ppt_empate',
      atacante: 0,
      signoHumano,
      signoRival,
      texto: msg,
    };
    registrar(estado, `Batalla Astral PPT: ${msg}`);
    return 'empate';
  }

  const ganaHumano = PPT_VENCE_A[signoHumano] === signoRival;
  const ganador = ganaHumano ? estado.jugadores[0] : estado.jugadores[1];
  const perdedor = ganaHumano ? estado.jugadores[1] : estado.jugadores[0];
  let danio = danioPptBatallaCielo(estado);
  if (perdedor.escudoLider > 0) {
    const absorbido = Math.min(danio, perdedor.escudoLider);
    perdedor.escudoLider -= absorbido;
    danio -= absorbido;
  }
  batalla.pvLideres[perdedor.indice] = Math.max(0, batalla.pvLideres[perdedor.indice] - danio);
  batalla.esperandoPpt = false;
  const msg = `${signoHumano} vs ${signoRival} · ¡${ganador.lider} impacta con ${danio} de daño a ${perdedor.lider}!`;
  batalla.ultimoPpt = msg;
  batalla.ultimoGolpe = msg;
  batalla.ultimoEvento = {
    uid: estado.contadorUid,
    tipo: 'ppt_gana',
    atacante: ganador.indice,
    objetivo: perdedor.indice,
    danio,
    signoHumano,
    signoRival,
    texto: msg,
  };
  registrar(estado, `Batalla Astral PPT: ${msg}`);

  // Si el daño del duelo derriba al líder, se aplica el golpe directo al castillo y avanza la fase.
  if (batalla.pvLideres[perdedor.indice] <= 0) {
    const golpeDirecto = Math.min(
      REGLAS.maxDanioTerritorioLider,
      estadisticasLiderActual(estado).ataque + bonoFaseDeLider(estado, ganador)
    );
    perdedor.pv = Math.max(0, perdedor.pv - golpeDirecto);
    registrar(
      estado,
      `Cae el líder de ${perdedor.nombre} en el duelo astral: ${ganador.nombre} inflige ${golpeDirecto} de daño al castillo.`
    );
    terminarBatallaYAvanzarFase(estado);
  }

  return ganaHumano ? 'humano' : 'rival';
}

/** Resuelve la Batalla Astral en tiempo real al mejor de 3 (cada asalto lo gana quien más golpeó al Sol/Luna). */
export function finalizarBatallaAstralRealTime(
  estado: EstadoPartida,
  resultado: {
    golpesHumano: number;
    golpesRival: number;
    ultimoGolpeador: 0 | 1;
    obstaculosRotos: number;
    vidaAstroMax: number;
    ganadorSerie?: 0 | 1;
    victoriasSerie?: [number, number];
  }
): { ganador: 0 | 1; danioCastillo: number; astro: 'Sol' | 'Luna' } | null {
  if (estado.subfase !== 'BATALLA_CIELO' || !estado.batalla) return null;
  const astro: 'Sol' | 'Luna' = esDia(estado) ? 'Sol' : 'Luna';
  const empate = resultado.golpesHumano === resultado.golpesRival;
  const indiceGanador: 0 | 1 =
    resultado.ganadorSerie !== undefined
      ? resultado.ganadorSerie
      : empate
        ? estado.batalla.turno
        : resultado.golpesHumano > resultado.golpesRival
          ? 0
          : 1;
  const ganador = estado.jugadores[indiceGanador];
  const perdedor = estado.jugadores[indiceGanador === 0 ? 1 : 0];
  const golpeDirecto = Math.min(
    REGLAS.maxDanioTerritorioLider,
    estadisticasLiderActual(estado).ataque + bonoFaseDeLider(estado, ganador)
  );
  perdedor.pv = Math.max(0, perdedor.pv - golpeDirecto);

  const marcadorSerie = resultado.victoriasSerie
    ? ` (${resultado.victoriasSerie[0]}-${resultado.victoriasSerie[1]} en asaltos)`
    : '';
  const motivo = empate
    ? `Empate en impactos totales (${resultado.golpesHumano}-${resultado.golpesRival})${marcadorSerie}.`
    : `${estado.jugadores[0].lider} ${resultado.golpesHumano} impactos vs ${estado.jugadores[1].lider} ${resultado.golpesRival} impactos${marcadorSerie}.`;
  registrar(
    estado,
    `¡Fin de la Batalla Astral (${astro})! ${motivo} Gana ${ganador.lider} e inflige ${golpeDirecto} de daño al castillo de ${perdedor.nombre}.`
  );
  terminarBatallaYAvanzarFase(estado);
  return { ganador: indiceGanador, danioCastillo: golpeDirecto, astro };
}

/** Cierra la batalla en el cielo y evalúa fin de partida o cambio de fase. */
function terminarBatallaYAvanzarFase(estado: EstadoPartida): void {
  estado.batalla = null;
  const [humano, rival] = estado.jugadores;

  if (humano.pv <= 0 || rival.pv <= 0 || estado.fase >= REGLAS.totalFases - 1) {
    estado.subfase = 'FIN';
    if (humano.pv === rival.pv) {
      estado.ganador = 'empate';
      registrar(estado, 'Fin de la partida: ¡Empate!');
    } else {
      estado.ganador = humano.pv > rival.pv ? 0 : 1;
      registrar(
        estado,
        humano.pv > rival.pv ? 'Fin de la partida: ¡Ganaste!' : 'Fin de la partida: Ganó el rival.'
      );
    }
    return;
  }

  cambiarDeFase(estado);
  iniciarRonda(estado);
}
