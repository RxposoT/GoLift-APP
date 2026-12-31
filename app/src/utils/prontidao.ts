interface RespostasCheckin {
  sonoHoras: number;
  /** Respostas de 1 a 5 */
  sonoQualidade: number;
  energia: number;
  stress: number;
}

// Soma mínima (1, 1, 0 h, stress 5) e máxima (5, 5, 8 h ou mais, stress 1)
const MINIMO = 6;
const MAXIMO = 32;

/** Prontidão de 1 a 10. */
export function calcularProntidao({ sonoHoras, sonoQualidade, energia, stress }: RespostasCheckin): number {
  const soma = sonoQualidade * 2 + energia * 2 + Math.min((sonoHoras / 8) * 2, 2) + (6 - stress) * 2;
  const nota = Math.round(1 + (9 * (soma - MINIMO)) / (MAXIMO - MINIMO));
  return Math.max(1, Math.min(nota, 10));
}
