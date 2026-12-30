import React, { useEffect, useState } from 'react';
import { Check, Dices, Shield, Castle, Sun, Moon, Sparkles, ArrowRight } from 'lucide-react';
import {
  Carril,
  EstadoPartida,
  NATURALEZA_LIDER,
  esDia,
  nombreCarril,
} from '../game';
import { CardArt } from './CardArt';

const ALTAR_BACKDROP = '/src/assets/images/equinox_altar_backdrop_1798474009435.jpg';

interface DefenseDraftModalProps {
  estado: EstadoPartida;
  onTirarDado: () => void;
  onColocarDefensa: (tipo: 'muralla' | 'torre', carril: Carril) => void;
  onContinuar: () => void;
}

const DADO_PUNTOS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

const DadoCara: React.FC<{ valor: number; girando: boolean; esSolar: boolean }> = ({
  valor,
  girando,
  esSolar,
}) => {
  const pips = DADO_PUNTOS[Math.max(1, Math.min(6, valor))] ?? DADO_PUNTOS[1];
  return (
    <div
      className={`relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 shadow-[0_10px_28px_rgba(0,0,0,0.65)] transition-transform duration-150 ${
        girando ? 'animate-spin' : ''
      } ${
        esSolar
          ? 'border-[#ffd166] bg-gradient-to-br from-[#3a220b] to-[#1a0f05]'
          : 'border-[#93c5fd] bg-gradient-to-br from-[#132c5e] to-[#081228]'
      }`}
    >
      <svg viewBox="0 0 100 100" className="w-full h-full">
        {pips.map(([cx, cy], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={8.5}
            fill={esSolar ? '#ffe599' : '#dbeafe'}
          />
        ))}
      </svg>
    </div>
  );
};

export const DefenseDraftModal: React.FC<DefenseDraftModalProps> = ({
  estado,
  onTirarDado,
  onColocarDefensa,
  onContinuar,
}) => {
  const draft = estado.draftDefensas;
  const humano = estado.jugadores[0];
  const rival = estado.jugadores[1];
  const dia = esDia(estado);
  const natH = NATURALEZA_LIDER[humano.lider];
  const natR = NATURALEZA_LIDER[rival.lider];

  const [tipoSel, setTipoSel] = useState<'muralla' | 'torre'>('muralla');
  const [girandoDado, setGirandoDado] = useState(false);
  const [caraAnim0, setCaraAnim0] = useState(1);
  const [caraAnim1, setCaraAnim1] = useState(1);

  const resH = draft?.reservas[0] ?? { muralla: 0, torre: 0 };

  // Si se agota el tipo seleccionado, cambia automáticamente al otro disponible.
  useEffect(() => {
    if (resH[tipoSel] <= 0) {
      if (resH.muralla > 0) setTipoSel('muralla');
      else if (resH.torre > 0) setTipoSel('torre');
    }
  }, [resH.muralla, resH.torre, tipoSel]);

  if (!draft) return null;

  const esperandoDado = Boolean(draft.dado && !draft.dado.resuelto);
  const completado = draft.paso >= draft.orden.length;
  const turnoActual = !completado ? draft.orden[draft.paso] : null;
  const esMiTurno = !esperandoDado && !completado && turnoActual === 0;

  const handleRoll = () => {
    if (girandoDado) return;
    setGirandoDado(true);
    const interval = window.setInterval(() => {
      setCaraAnim0(1 + Math.floor(Math.random() * 6));
      setCaraAnim1(1 + Math.floor(Math.random() * 6));
    }, 80);
    window.setTimeout(() => {
      window.clearInterval(interval);
      setGirandoDado(false);
      onTirarDado();
    }, 760);
  };

  const etiquetaLetra = (idx: 0 | 1) => (idx === draft.primero ? 'A' : 'B');
  const defEnCarril = (jugIdx: 0 | 1, carril: Carril) =>
    estado.jugadores[jugIdx].defensas.find((d) => d.carril === carril) ?? null;

  const motivoTexto = esperandoDado
    ? 'Ambos líderes comparten la misma naturaleza: tirad el dado para decidir quién elige primero (A).'
    : draft.motivo === 'dado'
      ? `Dado resuelto: Tú (${draft.dado?.d0}) vs Rival (${draft.dado?.d1}). Empieza ${estado.jugadores[draft.primero].nombre} (A).`
      : `Fase ${dia ? 'Solar (Día)' : 'Lunar (Noche)'}: ${estado.jugadores[draft.primero].nombre} no está a favor en fase y elige primero (A).`;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-2.5 sm:p-4 overflow-y-auto eq-anim-fade"
      role="dialog"
      aria-modal="true"
      aria-label="Configuración de defensas"
    >
      <img
        src={ALTAR_BACKDROP}
        alt=""
        decoding="async"
        referrerPolicy="no-referrer"
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover object-center opacity-55"
      />
      <div
        className={`fixed inset-0 ${
          dia
            ? 'bg-gradient-to-b from-[#170f06]/88 via-[#0e0b0a]/82 to-[#070609]/95'
            : 'bg-gradient-to-b from-[#060d24]/88 via-[#060c1f]/82 to-[#040713]/95'
        }`}
        aria-hidden="true"
      />

      <div
        className={`relative z-10 w-full max-w-[820px] max-h-[94dvh] overflow-y-auto eq-scroll rounded-2xl border-2 p-4 sm:p-6 shadow-[0_20px_60px_rgba(0,0,0,0.82)] ${
          dia
            ? 'border-[#f5c763]/70 bg-[#140e09]/94 text-[#fff6df]'
            : 'border-[#8ec2ff]/70 bg-[#091226]/94 text-[#eef5ff]'
        }`}
      >
        {/* Cabecera */}
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.16em] opacity-85">
            {dia ? <Sun className="w-3.5 h-3.5 text-[#ffd166]" /> : <Moon className="w-3.5 h-3.5 text-[#93c5fd]" />}
            <span>
              Fase {dia ? 'Día' : 'Noche'} · Configuración de defensas
            </span>
          </div>
          <h2 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-wide">
            {esperandoDado
              ? 'Duelo de dado'
              : completado
                ? '¡Defensas desplegadas!'
                : esMiTurno
                  ? 'Elige y coloca tu defensa'
                  : 'El rival está posicionando...'}
          </h2>
          <p className="mt-1 text-[12px] sm:text-[13px] opacity-85 max-w-[60ch] mx-auto leading-snug">
            {motivoTexto}
          </p>
        </div>

        {/* Vista de dado cuando ambos son de la misma naturaleza */}
        {esperandoDado ? (
          <div className="mt-6 flex flex-col items-center gap-5 py-4">
            <div className="flex items-center justify-center gap-6 sm:gap-10">
              <div className="flex flex-col items-center gap-2">
                <DadoCara
                  valor={girandoDado ? caraAnim0 : draft.dado?.d0 ?? 1}
                  girando={girandoDado}
                  esSolar={natH === 'Día'}
                />
                <span className="font-display text-sm font-bold">Tú · {humano.lider}</span>
              </div>
              <span className="font-display text-lg font-extrabold opacity-60">VS</span>
              <div className="flex flex-col items-center gap-2">
                <DadoCara
                  valor={girandoDado ? caraAnim1 : draft.dado?.d1 ?? 1}
                  girando={girandoDado}
                  esSolar={natR === 'Día'}
                />
                <span className="font-display text-sm font-bold">Rival · {rival.lider}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRoll}
              disabled={girandoDado}
              className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-gradient-to-b from-[#f4c961] to-[#d99d2b] hover:from-[#ffd675] hover:to-[#e5aa36] text-[#1a1103] font-display font-extrabold text-[15px] shadow-[0_6px_22px_rgba(229,179,76,0.4)] cursor-pointer disabled:opacity-60"
            >
              <Dices className="w-5 h-5" />
              {girandoDado ? 'Lanzando...' : 'Tirar dado'}
            </button>
          </div>
        ) : (
          <>
            {/* Secuencia exacta A B B A A B */}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
              {draft.orden.map((jugIdx, i) => {
                const hecho = i < draft.paso;
                const activo = i === draft.paso && !completado;
                const esHumanoSlot = jugIdx === 0;
                return (
                  <div
                    key={`ord-${i}`}
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                      activo
                        ? 'scale-105 border-[#fde047] bg-[#fde047]/20 text-[#fff8cc] shadow-[0_0_16px_rgba(253,224,71,0.35)]'
                        : hecho
                          ? esHumanoSlot
                            ? 'border-[#34d399]/55 bg-[#065f46]/35 text-[#a7f3d0]'
                            : 'border-[#f87171]/45 bg-[#7f1d1d]/30 text-[#fecaca]'
                          : 'border-white/15 bg-white/5 text-white/55'
                    }`}
                  >
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-black/35 font-display text-[12px]">
                      {etiquetaLetra(jugIdx)}
                    </span>
                    <span className="hidden sm:inline">{esHumanoSlot ? 'Tú' : 'Rival'}</span>
                    {hecho && <Check className="w-3 h-3" />}
                  </div>
                );
              })}
            </div>

            {/* Campo de batalla 3 carriles: Rival arriba, Río al medio, Tú abajo */}
            <div className="mt-5 rounded-2xl border border-white/15 bg-[#060c1b]/75 p-3 sm:p-4">
              {/* Fila Rival */}
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#fca5a5]">
                  Rival · {rival.lider} ({rival.defensas.length}/3)
                </span>
                <span className="text-[10.5px] opacity-65 tabular-nums">
                  Reserva: {draft.reservas[1].muralla}M · {draft.reservas[1].torre}T
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {([0, 1, 2] as Carril[]).map((c) => {
                  const def = defEnCarril(1, c);
                  return (
                    <div
                      key={`rival-${c}`}
                      className={`h-[96px] sm:h-[112px] rounded-xl border flex flex-col items-center justify-center p-1.5 transition-all ${
                        def
                          ? 'border-[#f87171]/55 bg-[#2a121b]/85'
                          : 'border-white/12 border-dashed bg-white/[0.03]'
                      }`}
                    >
                      {def ? (
                        <>
                          <div className="w-14 h-12 sm:w-16 sm:h-14 rounded-lg overflow-hidden border border-white/20 bg-black/40">
                            <CardArt id={def.id} naturalezaLider={natR} />
                          </div>
                          <span className="mt-1 font-display text-[11px] font-bold leading-tight">
                            {def.id === 'muralla' ? 'Muralla' : 'Torre'}
                          </span>
                          <span className="text-[9.5px] text-[#93c5fd] font-bold tabular-nums">
                            {def.pv} PV
                          </span>
                        </>
                      ) : (
                        <span className="text-[10px] uppercase tracking-wider opacity-40">
                          {nombreCarril(c)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Río divisorio cósmico */}
              <div className="my-2.5 h-2 rounded-full bg-gradient-to-r from-[#581c87]/60 via-[#d946ef]/70 to-[#581c87]/60 shadow-[0_0_12px_rgba(217,70,239,0.45)]" />

              {/* Fila Tú */}
              <div className="flex items-center justify-between mb-1.5 px-1">
                <span className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#86efac]">
                  Tú · {humano.lider} ({humano.defensas.length}/3)
                </span>
                <span className="text-[10.5px] opacity-65 tabular-nums">
                  Toca un carril vacío para colocar
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:gap-3">
                {([0, 1, 2] as Carril[]).map((c) => {
                  const def = defEnCarril(0, c);
                  const puedePoner = esMiTurno && !def && resH[tipoSel] > 0;
                  return (
                    <button
                      key={`hum-${c}`}
                      type="button"
                      disabled={!puedePoner}
                      onClick={() => puedePoner && onColocarDefensa(tipoSel, c)}
                      className={`h-[98px] sm:h-[116px] rounded-xl border-2 flex flex-col items-center justify-center p-1.5 transition-all ${
                        def
                          ? 'border-[#34d399]/65 bg-[#0b2a22]/85 cursor-default'
                          : puedePoner
                            ? 'border-[#fde047]/80 border-dashed bg-[#fde047]/10 hover:bg-[#fde047]/22 hover:scale-[1.02] cursor-pointer shadow-[0_0_14px_rgba(253,224,71,0.18)]'
                            : 'border-white/15 border-dashed bg-white/[0.03] opacity-65 cursor-default'
                      }`}
                    >
                      {def ? (
                        <>
                          <div className="w-14 h-12 sm:w-16 sm:h-14 rounded-lg overflow-hidden border border-[#6ee7b7]/50 bg-black/40">
                            <CardArt id={def.id} naturalezaLider={natH} />
                          </div>
                          <span className="mt-1 font-display text-[11px] font-bold leading-tight">
                            {def.id === 'muralla' ? 'Muralla' : 'Torre'}
                          </span>
                          <span className="text-[9.5px] text-[#93c5fd] font-bold tabular-nums">
                            {def.pv} PV
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[#fef08a]">
                            {nombreCarril(c)}
                          </span>
                          {puedePoner && (
                            <span className="mt-1 text-[10px] opacity-85">
                              + {tipoSel === 'muralla' ? 'Muralla' : 'Torre'}
                            </span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Selector de reserva (2 Murallas y 3 Torres por jugador, escoges 3) */}
            {!completado ? (
              <div className="mt-4">
                <div className="text-[10.5px] font-bold uppercase tracking-[0.14em] opacity-75 text-center mb-2">
                  Tu arsenal de defensas (elige 3 en total)
                </div>
                <div className="grid grid-cols-2 gap-3 max-w-[540px] mx-auto">
                  {(['muralla', 'torre'] as const).map((tipo) => {
                    const disp = resH[tipo];
                    const activo = tipoSel === tipo && disp > 0;
                    const disabled = disp <= 0 || !esMiTurno;
                    return (
                      <button
                        key={tipo}
                        type="button"
                        disabled={disp <= 0}
                        onClick={() => setTipoSel(tipo)}
                        className={`flex items-center gap-3 rounded-xl border-2 p-2.5 sm:p-3 text-left transition-all ${
                          activo
                            ? 'border-[#fde047] bg-[#fde047]/15 shadow-[0_0_16px_rgba(253,224,71,0.28)] cursor-pointer'
                            : disp > 0
                              ? 'border-white/25 bg-white/[0.06] hover:border-white/45 cursor-pointer'
                              : 'border-white/10 bg-white/[0.02] opacity-40 cursor-not-allowed'
                        } ${disabled && disp > 0 ? 'opacity-70' : ''}`}
                      >
                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden shrink-0 border border-white/20 bg-black/40">
                          <CardArt id={tipo} naturalezaLider={natH} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-display text-sm sm:text-base font-bold inline-flex items-center gap-1">
                              {tipo === 'muralla' ? (
                                <Shield className="w-3.5 h-3.5 text-[#93c5fd]" />
                              ) : (
                                <Castle className="w-3.5 h-3.5 text-[#fcd34d]" />
                              )}
                              {tipo === 'muralla' ? 'Muralla' : 'Torre'}
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-black/45 text-[11px] font-extrabold tabular-nums">
                              ×{disp}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[10.5px] opacity-80 leading-tight">
                            {tipo === 'muralla'
                              ? '6 PV · Reduce en 1 el daño a tus soldados.'
                              : '3 PV · Dispara a enemigos cuerpo a cuerpo que cruzan.'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-5 flex justify-center">
                <button
                  type="button"
                  onClick={onContinuar}
                  className="inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-gradient-to-b from-[#f4c961] to-[#d99d2b] hover:from-[#ffd675] hover:to-[#e5aa36] text-[#1a1103] font-display font-extrabold text-[14.5px] shadow-[0_6px_22px_rgba(229,179,76,0.38)] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  Repartir cartas
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
