import { parsePeso, type ExercicioAtivo } from "./series";

export interface NivelXp {
  xp: number;
  nivel: number;
}

export type MotivoXp = "Primeira vez" | "Novo recorde" | "Mais carga do que na última vez" | "Concluído";

export interface LinhaXp {
  nome: string;
  motivo: MotivoXp;
  xp: number;
}

const XP: Record<MotivoXp, number> = {
  "Primeira vez": 20,
  "Novo recorde": 25,
  "Mais carga do que na última vez": 15,
  Concluído: 10,
};

export const xpDoNivel = (nivel: number) => nivel * 100;

/**
 * XP por exercício. As cargas máximas têm de ser lidas antes de gravar a sessão atual:
 * null é um exercício nunca feito e a ausência é um histórico que não foi possível ler.
 */
export function calcularXp(
  exercicios: ExercicioAtivo[],
  cargasMaximas: Record<number, number | null>
): { total: number; linhas: LinhaXp[] } {
  const linhas: LinhaXp[] = [];
  for (const { id, nome, series, previousSeries } of exercicios) {
    const feitas = series.filter((s) => s.concluida);
    if (feitas.length === 0) continue;

    const carga = Math.max(...feitas.map((s) => parsePeso(s.peso)));
    const recorde = cargasMaximas[id];
    const cargaAnterior = Math.max(0, ...(previousSeries ?? []).map((s) => parsePeso(s.peso)));

    let motivo: MotivoXp = "Concluído";
    if (recorde === null) motivo = "Primeira vez";
    else if (recorde !== undefined && carga > recorde) motivo = "Novo recorde";
    else if (cargaAnterior > 0 && carga > cargaAnterior) motivo = "Mais carga do que na última vez";
    linhas.push({ nome, motivo, xp: XP[motivo] });
  }
  return { total: linhas.reduce((soma, l) => soma + l.xp, 0), linhas };
}

export function aplicarXp({ xp, nivel }: NivelXp, ganho: number): NivelXp {
  let total = xp + ganho;
  while (total >= xpDoNivel(nivel)) {
    total -= xpDoNivel(nivel);
    nivel += 1;
  }
  return { xp: total, nivel };
}
