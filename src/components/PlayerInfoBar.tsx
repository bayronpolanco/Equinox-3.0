import React from 'react';
import { Castle, Layers, Shield, Swords, Trash2 } from 'lucide-react';
import {
  EstadoJugador,
  EstadoPartida,
  NombreLider,
  NombreTalisman,
  REGLAS,
  ataqueEfectivoDe,
  bonoFaseDeLider,
  estadisticasLiderActual,
} from '../game';
import { TalismanJewelsHud } from './TalismanJewelsHud';
import { TipoPila } from './DeckModal';

const RETRATO_LIDER: Record<NombreLider, string> = {
  Kopos: '/src/assets/images/kopos_solar_leader_1798400815054.jpg',
  Neevas: '/src/assets/images/neevas_lunar_leader_1798400813852.jpg',
};

interface PlayerInfoBarProps {
  estado: EstadoPartida;
  jugador: EstadoJugador;
  esHumano: boolean;
  modoJoyaActivo?: boolean;
  modoPrestadaActivo?: boolean;
  onClickJoyaActiva?: () => void;
  onClickHabilidadPrestada?: () => void;
  onLongPressTalisman?: (nombre: NombreTalisman) => void;
  onAbrirPila?: (tipo: TipoPila) => void;
  /** Mensaje de estado de turno fusionado en la parte superior izquierda (ej. "Tu turno: ..."). */
  mensajeTurno?: string;
}

export const PlayerInfoBar: React.FC<PlayerInfoBarProps> = ({
  estado,
  jugador,
  esHumano,
  modoJoyaActivo = false,
  modoPrestadaActivo = false,
  onClickJoyaActiva,
  onClickHabilidadPrestada,
  onLongPressTalisman,
  onAbrirPila,
  mensajeTurno,
}) => {
  const { pv: pvLider, ataque: atqLider } = estadisticasLiderActual(estado);
  const bonoFase = bonoFaseDeLider(estado, jugador);
  const totalSegs = REGLAS.pvPuebloInicial;
  const pvActual = Math.max(0, Math.min(totalSegs, jugador.pv));
  const pvCastilloPct = (pvActual / totalSegs) * 100;
  const atqCampoTotal = jugador.soldados.reduce(
    (sum, s) => sum + (s.cubriendoUid ? 0 : ataqueEfectivoDe(estado, jugador, s)),
    0
  );
  const defensasActivas = jugador.defensas.filter((d) => d.pv > 0).length;

  const faseIdx = estado.fase % 4;
  const acentoFase =
    faseIdx === 0
      ? 'shadow-[inset_0_1px_0_rgba(255,214,140,0.28),0_8px_22px_rgba(0,0,0,0.4)]'
      : faseIdx === 1
        ? 'shadow-[inset_0_1px_0_rgba(196,181,253,0.3),0_8px_22px_rgba(20,10,48,0.45)]'
        : faseIdx === 2
          ? 'shadow-[inset_0_1px_0_rgba(167,243,208,0.28),0_8px_22px_rgba(8,36,28,0.42)]'
          : 'shadow-[inset_0_1px_0_rgba(147,197,253,0.3),0_8px_22px_rgba(8,18,46,0.48)]';

  return (
    <section
      aria-label={`Barra de ${esHumano ? 'tu información' : 'información rival'}`}
      className={`eq-info-bar eq-ornate-frame w-full shrink-0 rounded-xl px-2 py-1 flex flex-col md:flex-row md:items-center md:justify-between gap-1 md:gap-2 border ${acentoFase} ${
        esHumano
          ? 'border-[#38bdf8]/55 bg-[#0a162e]/95'
          : 'border-[#fb7185]/55 bg-[#201020]/95'
      }`}
    >
      {/* Izquierda: Retrato legendario ampliado + Identidad + Barra segmentada PV + Guía de turno */}
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <span
          className={`inline-block w-9 h-9 sm:w-11 sm:h-11 shrink-0 overflow-hidden rounded-xl border-2 shadow-md ${
            jugador.lider === 'Kopos'
              ? 'border-[#f5c451] shadow-[0_0_10px_rgba(245,196,81,0.35)]'
              : 'border-[#7cc4ff] shadow-[0_0_10px_rgba(124,196,255,0.35)]'
          }`}
          title={`${jugador.lider} · Castillo ${jugador.pv}/${REGLAS.pvPuebloInicial} PV`}
        >
          <img
            src={RETRATO_LIDER[jugador.lider]}
            alt={jugador.lider}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </span>

        <div className="min-w-0 flex-1">
          {/* Fila 1: Identidad + barra de vida segmentada por PV */}
          <div className="flex items-center gap-1.5 flex-wrap sm:flex-nowrap leading-none">
            <div className="flex items-center gap-1 min-w-0 shrink-0">
              <span
                className={`text-[9.5px] font-extrabold tracking-wider uppercase ${
                  esHumano ? 'text-[#7dd3fc]' : 'text-[#fda4af]'
                }`}
              >
                {esHumano ? 'TÚ' : 'Rival'}
              </span>
              <span aria-hidden="true" className="opacity-35 text-[9px]">·</span>
              <span className="font-display text-[13px] sm:text-[14.5px] font-bold text-[#fff8e8] truncate">
                {jugador.lider}
              </span>
              {bonoFase > 0 && (
                <span className="text-[9.5px] font-bold text-[#facc15] tabular-nums">
                  +{bonoFase}
                </span>
              )}
            </div>

            {/* Castillo PV con barra segmentada premium (1 segmento = 1 PV, marcas cada 5) */}
            <div
              className="flex items-center gap-1.5 min-w-[138px] max-w-[270px] flex-1"
              title={`Vida del castillo: ${jugador.pv} de ${REGLAS.pvPuebloInicial}`}
            >
              <span
                className={`inline-flex items-center justify-center w-5 h-5 rounded-md border shrink-0 ${
                  esHumano
                    ? 'border-[#4ade80]/55 bg-[#0a2a1c] text-[#86efac]'
                    : 'border-[#fb7185]/55 bg-[#33101d] text-[#fda4af]'
                }`}
              >
                <Castle className="w-3 h-3" />
              </span>
              <div
                className={`relative flex-1 h-3.5 sm:h-4 flex items-stretch gap-[1.5px] p-[2px] rounded-md bg-gradient-to-b from-[#050814] to-[#11182c] border shadow-[inset_0_1px_3px_rgba(0,0,0,0.85)] ${
                  jugador.lider === 'Kopos'
                    ? 'border-[#f5c451]/60'
                    : 'border-[#7cc4ff]/60'
                }`}
                role="progressbar"
                aria-valuenow={pvActual}
                aria-valuemin={0}
                aria-valuemax={totalSegs}
              >
                {Array.from({ length: totalSegs }).map((_, i) => {
                  const lleno = i < pvActual;
                  const grupoFin = i > 0 && (i + 1) % 5 === 0 && i < totalSegs - 1;
                  return (
                    <span
                      key={i}
                      className={`relative flex-1 rounded-[1.5px] transition-all duration-200 overflow-hidden ${
                        grupoFin ? 'mr-[2px]' : ''
                      } ${
                        lleno
                          ? esHumano
                            ? pvCastilloPct > 50
                              ? 'bg-gradient-to-b from-[#86efac] via-[#22c55e] to-[#15803d] shadow-[0_0_4px_rgba(34,197,94,0.45)]'
                              : pvCastilloPct > 25
                                ? 'bg-gradient-to-b from-[#fef08a] via-[#eab308] to-[#a16207]'
                                : 'bg-gradient-to-b from-[#fca5a5] via-[#ef4444] to-[#991b1b]'
                            : pvCastilloPct > 50
                              ? 'bg-gradient-to-b from-[#fda4af] via-[#f43f5e] to-[#9f1239] shadow-[0_0_4px_rgba(244,63,94,0.45)]'
                              : 'bg-gradient-to-b from-[#fca5a5] via-[#dc2626] to-[#7f1d1d]'
                          : 'bg-white/[0.06] border border-white/[0.04]'
                      }`}
                    >
                      {lleno && (
                        <span className="absolute inset-x-0 top-0 h-[38%] bg-white/30" />
                      )}
                    </span>
                  );
                })}
              </div>
              <span
                className={`text-[10.5px] sm:text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0 px-1.5 py-0.5 rounded border leading-none ${
                  esHumano
                    ? 'border-[#4ade80]/35 bg-[#082418]/90 text-[#dcfce7]'
                    : 'border-[#fb7185]/35 bg-[#2e0e1a]/90 text-[#ffe4e6]'
                }`}
              >
                {jugador.pv}/{totalSegs}
              </span>
            </div>
          </div>

          {/* Fila 2: Estadísticas compactas + guía de turno fusionada */}
          <div className="text-[9.5px] sm:text-[10px] text-[#dbe4f3] tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0 mt-0.5 leading-tight">
            <span className="inline-flex items-center gap-0.5 font-bold text-[#ffcb6b]" title="Ataque total activo en campo">
              <Swords className="w-2.5 h-2.5" />
              {atqCampoTotal}
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span className="font-semibold text-[#f1f5f9]">
              {jugador.soldados.length}/{REGLAS.maxSoldados} uds
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <span className="inline-flex items-center gap-0.5 font-semibold text-[#93c5fd]">
              <Shield className="w-2.5 h-2.5" />
              {defensasActivas}/{REGLAS.maxDefensas}
            </span>
            <span aria-hidden="true" className="opacity-30 hidden lg:inline">·</span>
            <span className="text-[#e2c680] font-semibold hidden lg:inline">
              Líder {pvLider}/{atqLider}
            </span>
            <span aria-hidden="true" className="opacity-30">·</span>
            <button
              type="button"
              onClick={() => onAbrirPila?.('mazo')}
              className="inline-flex items-center gap-0.5 font-semibold text-[#fff8e8] hover:text-[#facc15] underline decoration-dotted underline-offset-2 whitespace-nowrap cursor-pointer"
              title={esHumano ? 'Ver cartas restantes en tu mazo' : 'Ver contador del mazo rival'}
            >
              <Layers className="w-2.5 h-2.5" />
              {jugador.mazo.length}
            </button>
            <span aria-hidden="true" className="opacity-30">·</span>
            <button
              type="button"
              onClick={() => onAbrirPila?.('descarte')}
              className="inline-flex items-center gap-0.5 font-semibold text-[#fff8e8] hover:text-[#facc15] underline decoration-dotted underline-offset-2 whitespace-nowrap cursor-pointer"
              title={esHumano ? 'Ver cartas en tu descarte' : 'Ver cartas en el descarte rival'}
            >
              <Trash2 className="w-2.5 h-2.5" />
              {jugador.descarte.length}
            </button>
            {!esHumano && (
              <>
                <span aria-hidden="true" className="opacity-30">·</span>
                <span className="font-semibold text-[#fde68a]">Mano {jugador.mano.length}</span>
              </>
            )}
            {mensajeTurno && (
              <>
                <span aria-hidden="true" className="opacity-35 hidden sm:inline">·</span>
                <span className="text-[#ffe28a] font-semibold truncate max-w-[320px] sm:max-w-[380px]">
                  {mensajeTurno}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Centro/Derecha: Joyas Ascendentes Solar y Lunar siempre presentes */}
      <div className="w-full md:w-auto md:shrink-0 min-w-0">
        <TalismanJewelsHud
          estado={estado}
          jugador={jugador}
          esHumano={esHumano}
          modoJoyaActivo={modoJoyaActivo}
          modoPrestadaActivo={modoPrestadaActivo}
          onClickJoyaActiva={onClickJoyaActiva}
          onClickHabilidadPrestada={onClickHabilidadPrestada}
          onLongPressTalisman={onLongPressTalisman}
        />
      </div>
    </section>
  );
};
