export interface Serie {
  numero: number;
  repeticoes: string;
  peso: string;
  concluida: boolean;
}

export interface ExercicioAtivo {
  id: number;
  nome: string;
  series: Serie[];
  previousSeries?: Serie[]; // Dados do treino anterior
}

/** Lê uma carga escrita com vírgula ou ponto. Uma casa decimal, como na base de dados. */
export function parsePeso(valor: string | null | undefined): number {
  const peso = parseFloat(String(valor ?? "").replace(",", "."));
  return peso > 0 ? Math.round(peso * 10) / 10 : 0;
}

/** Mostra uma carga com vírgula decimal (62.5 → "62,5"). */
export function formatarPeso(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "";
  const peso = Number(valor);
  return Number.isNaN(peso) ? "" : String(peso).replace(".", ",");
}

/** Séries de um exercício na sessão devolvida por metricsApi.getSessionDetails. */
export function seriesAnteriores(detalhes: any, exercicioId: number): Serie[] | undefined {
  const exercicio = detalhes?.exercicios?.find((ex: any) => ex.id_exercicio === exercicioId);
  return exercicio?.series?.map((s: any) => ({
    numero: s.numero_serie,
    repeticoes: String(s.repeticoes ?? ""),
    peso: formatarPeso(s.peso),
    concluida: false,
  }));
}
