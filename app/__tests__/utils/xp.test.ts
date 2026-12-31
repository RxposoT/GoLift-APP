import { aplicarXp, calcularXp } from "../../src/utils/xp";

const serie = (peso: string, concluida = true) => ({ numero: 1, repeticoes: "8", peso, concluida });
const ex = (peso: string, anterior?: string) => ({
  id: 7,
  nome: "Supino",
  series: [serie(peso)],
  previousSeries: anterior === undefined ? undefined : [serie(anterior)],
});
const recorde = (peso: number | null) => ({ 7: peso });

describe("calcularXp", () => {
  it.each([
    ["Primeira vez", 20, ex("60"), recorde(null)],
    ["Novo recorde", 25, ex("62,5", "60"), recorde(62)],
    ["Mais carga do que na última vez", 15, ex("62,5", "60"), recorde(70)],
    ["Concluído", 10, ex("60", "60"), recorde(60)],
  ])("%s dá %i XP", (motivo, xp, exercicio, recordes) => {
    expect(calcularXp([exercicio], recordes)).toEqual({
      total: xp,
      linhas: [{ nome: "Supino", motivo, xp }],
    });
  });

  it("não trata como primeira vez um exercício já feito sem carga", () => {
    expect(calcularXp([ex("0")], recorde(0)).linhas[0].motivo).toBe("Concluído");
  });

  it("não inventa primeira vez nem recorde quando não conseguiu ler o histórico", () => {
    expect(calcularXp([ex("60")], {}).linhas[0].motivo).toBe("Concluído");
    expect(calcularXp([ex("62,5", "60")], {}).linhas[0].motivo).toBe("Mais carga do que na última vez");
  });

  it("ignora exercícios sem séries concluídas", () => {
    const porFazer = { id: 8, nome: "Remo", series: [serie("50", false)] };
    expect(calcularXp([ex("60", "60"), porFazer], recorde(60)).total).toBe(10);
  });
});

describe("aplicarXp", () => {
  it("soma dentro do nível", () => {
    expect(aplicarXp({ xp: 120, nivel: 3 }, 50)).toEqual({ xp: 170, nivel: 3 });
  });

  it("sobe um ou mais níveis e guarda o resto", () => {
    expect(aplicarXp({ xp: 90, nivel: 1 }, 25)).toEqual({ xp: 15, nivel: 2 });
    expect(aplicarXp({ xp: 90, nivel: 1 }, 225)).toEqual({ xp: 15, nivel: 3 });
  });
});
