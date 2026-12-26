import { athleteRepository } from '../../data/athlete/athleteRepository';
import type { DailySession } from '../../data/athlete/types';
import { applyTestResults, seasonTestMessage, type TestResult } from '../../engine/testResults';
import { PR_KEY_LABEL } from '../../engine/responseProfile';
import { resetUpcomingSessions } from '../../lib/sessionCacheReset';
import { toLocalIsoDate } from '../../engine/periodization';

/**
 * Guarda las marcas que salen de un día de test (hoy o uno pasado) y rehace las sesiones que aún no se han hecho, porque sus kilos salían
 * de las de antes. Devuelve lo que hay que decirle al atleta.
 */
export function saveTestMarks(session: DailySession, results: TestResult[], evidence: boolean): { text: string; tone: 'ok' | 'warn' } | null {
  if (results.length === 0) return null;
  const season = Boolean(session.planLabel);
  const profile = athleteRepository.getProfile();
  const outcome = applyTestResults(profile.prs, results, { season, evidence, date: session.date, prLog: profile.prLog });
  if (outcome.changes.length > 0) {
    athleteRepository.saveProfile({ ...profile, prs: outcome.prs });
    resetUpcomingSessions(toLocalIsoDate(new Date()));
  }
  if (season) {
    const text = seasonTestMessage(outcome);
    return text ? { text, tone: outcome.doubtful.length > 0 ? 'warn' : 'ok' } : null;
  }
  // Fuera de la temporada el récord ya lo anuncia el Dashboard: aquí solo se explica por qué no se ha guardado.
  const weak = outcome.noEvidence[0];
  if (!weak) return null;
  return {
    text: `Anotado ${weak.to} kg en ${PR_KEY_LABEL[weak.key] ?? weak.key}, pero no se ha actualizado tu PR — un test real solo cuenta si vas a Rx y con RPE alto (cerca del límite).`,
    tone: 'warn',
  };
}
