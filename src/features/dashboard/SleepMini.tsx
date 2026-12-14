import { Moon } from "lucide-react";
import { hoursText, morningRows } from "../../engine/energy";
import type { ReadinessScore } from "../../engine/readinessScore";
import type { ReadinessCheck } from "../../data/athlete/types";
import { PartGuard } from "../shell/PartGuard";
import { MiniCard } from "./MiniCard";
import { SLEEP_CHART_MIN_NIGHTS, sleepWeek } from "./sleepWeek";

const LETTER = ["D", "L", "M", "X", "J", "V", "S"];
/** Las horas que ocupan toda la altura del gráfico, y la línea de referencia. */
const CHART_MAX = 9;
const REF_HOURS = 7;

/**
 * La noche de ayer como minitarjeta, la primera de «Tu día»: las horas dormidas (y de dónde salen) y lo que te devolvieron en energía. Al tocarla se
 * abre la pantalla del sueño. Sin las horas del check-in (se suponen) no sale: no hay noche que contar.
 */
export function SleepMini({
  readiness,
  source,
  onOpen,
  log = [],
  dayIso,
}: {
  readiness: ReadinessScore;
  source: "pulsera" | "check-in";
  onOpen: () => void;
  /** El registro de check-ins, para las últimas siete noches. */ log?: ReadinessCheck[];
  dayIso?: string;
}) {
  const e = readiness.energy;
  if (!e || !e.sleepKnown) return null;
  const net = e.sleepGain - e.shortNight;
  const week = dayIso ? sleepWeek(log, dayIso, e.sleepHours, net) : null;
  const subtitle = [
    hoursText(e.sleepHours),
    source,
    e.shortNight > 0 ? "noche corta" : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <PartGuard name="el sueño" fallback={null}>
      <MiniCard
        icon={Moon}
        tone="sueno"
        title="Sueño"
        subtitle={subtitle}
        testId="sleep-card"
        fold
        chip={
          <span
            className={`num inline-flex h-7 items-center rounded-md px-2 text-xs font-semibold ${net >= 0 ? "bg-sleep/15 text-sleep" : "bg-white/10 text-white"}`}
            data-testid="energy-pill"
          >
            {net >= 0 ? "+" : "−"}
            {Math.abs(net)} %
          </span>
        }
      >
        <div className="flex flex-col gap-2">
          {week && week.count >= SLEEP_CHART_MIN_NIGHTS && (
            <div data-testid="sleep-chart">
              <p className="text-[11px] text-neutral-500">
                Últimas 7 noches · horas
              </p>
              <div className="relative mt-1 flex h-16 items-end gap-1.5">
                <span
                  className="pointer-events-none absolute inset-x-0 border-t border-dashed border-white/30"
                  style={{ bottom: `${(REF_HOURS / CHART_MAX) * 100}%` }}
                  aria-hidden="true"
                />
                {week.nights.map((n, i) => (
                  <span
                    key={n.date}
                    className={`flex-1 rounded-t ${n.hours === null ? "bg-white/[0.06]" : i === week.nights.length - 1 ? "bg-sleep" : "bg-sleep/50"}`}
                    style={{
                      height:
                        n.hours === null
                          ? "6%"
                          : `${Math.min(100, (n.hours / CHART_MAX) * 100)}%`,
                    }}
                    title={n.hours === null ? "Sin dato" : hoursText(n.hours)}
                    data-testid="sleep-bar"
                  />
                ))}
              </div>
              <div className="mt-1 flex gap-1.5 text-[11px] text-neutral-500">
                {week.nights.map((n) => (
                  <span key={n.date} className="flex-1 text-center">
                    {LETTER[new Date(`${n.date}T12:00:00`).getDay()]}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-right text-[11px] text-neutral-500">
                - - {REF_HOURS} h de referencia
              </p>
            </div>
          )}
          {week?.text && (
            <p
              className="text-xs leading-snug text-neutral-300"
              data-testid="sleep-text"
            >
              {week.text}
            </p>
          )}
          {/* Sin frase de la semana (pocas noches), el desglose de la noche de siempre. */}
          {!week?.text && (
            <dl className="flex flex-col gap-1.5" data-testid="sleep-detail">
              {morningRows(e)
                .filter(
                  (row) => row.key === "sueno" || row.key === "noche-corta",
                )
                .map((row) => (
                  <div
                    key={row.key}
                    className="flex items-baseline justify-between gap-3 text-[13px]"
                  >
                    <dt className="min-w-0 text-neutral-300">{row.label}</dt>
                    <dd
                      className={`num shrink-0 font-semibold ${row.value < 0 ? "text-white" : "text-sleep"}`}
                    >
                      {row.value >= 0 ? "+" : "−"}
                      {Math.abs(row.value)} %
                    </dd>
                  </div>
                ))}
            </dl>
          )}
          <button
            type="button"
            onClick={onOpen}
            className="min-h-9 text-center text-[13px] font-medium text-neutral-300 transition-colors hover:text-white"
            data-testid="sleep-open"
          >
            Abrir el sueño
          </button>
        </div>
      </MiniCard>
    </PartGuard>
  );
}
