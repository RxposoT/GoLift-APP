/** Cronómetro calculado pelo relógio, para não depender de a app estar em primeiro plano. */
export interface Cronometro {
  inicio: number;
  pausadoMs: number;
  pausadoEm: number | null;
}

export function iniciarCronometro(agora: number): Cronometro {
  return { inicio: agora, pausadoMs: 0, pausadoEm: null };
}

export function pausar(c: Cronometro, agora: number): Cronometro {
  return c.pausadoEm === null ? { ...c, pausadoEm: agora } : c;
}

export function retomar(c: Cronometro, agora: number): Cronometro {
  if (c.pausadoEm === null) return c;
  return { ...c, pausadoMs: c.pausadoMs + agora - c.pausadoEm, pausadoEm: null };
}

export function segundosDecorridos(c: Cronometro, agora: number): number {
  return Math.max(0, Math.floor(((c.pausadoEm ?? agora) - c.inicio - c.pausadoMs) / 1000));
}

export function segundosRestantes(fim: number, agora: number): number {
  return Math.max(0, Math.ceil((fim - agora) / 1000));
}
