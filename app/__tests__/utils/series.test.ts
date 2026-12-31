import { formatarPeso, parsePeso, seriesAnteriores } from "../../src/utils/series";

describe("parsePeso", () => {
  it.each([
    ["62,5", 62.5],
    ["62.5", 62.5],
    ["60", 60],
    [" 22,5 ", 22.5],
  ])("lê %p como %p", (texto, esperado) => {
    expect(parsePeso(texto)).toBe(esperado);
  });

  it.each(["", "-", "abc", "-5", null, undefined])("devolve 0 para %p", (texto) => {
    expect(parsePeso(texto)).toBe(0);
  });

  it("arredonda a uma casa decimal, como a base de dados", () => {
    expect(parsePeso("61,25")).toBe(61.3);
  });
});

describe("formatarPeso", () => {
  it.each([
    [62.5, "62,5"],
    [60, "60"],
    ["22.5", "22,5"],
    ["60.0", "60"],
    [0, "0"],
  ])("mostra %p como %p", (valor, esperado) => {
    expect(formatarPeso(valor)).toBe(esperado);
  });

  it.each([null, undefined, ""])("devolve texto vazio para %p", (valor) => {
    expect(formatarPeso(valor)).toBe("");
  });
});

describe("seriesAnteriores", () => {
  // Formato devolvido por metricsApi.getSessionDetails
  const detalhes = {
    exercicios: [
      {
        id_exercicio: 7,
        series: [
          { numero_serie: 1, repeticoes: 10, peso: 60 },
          { numero_serie: 2, repeticoes: 8, peso: 62.5 },
        ],
      },
    ],
  };

  it("encontra o exercício pelo id_exercicio da sessão", () => {
    expect(seriesAnteriores(detalhes, 7)).toEqual([
      { numero: 1, repeticoes: "10", peso: "60", concluida: false },
      { numero: 2, repeticoes: "8", peso: "62,5", concluida: false },
    ]);
  });

  it("não devolve séries quando o exercício ou a sessão não existem", () => {
    expect(seriesAnteriores(detalhes, 8)).toBeUndefined();
    expect(seriesAnteriores(null, 7)).toBeUndefined();
  });
});
