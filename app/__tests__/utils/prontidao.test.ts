import { calcularProntidao } from "../../src/utils/prontidao";

describe("calcularProntidao", () => {
  it("usa os extremos da escala", () => {
    expect(calcularProntidao({ sonoHoras: 0, sonoQualidade: 1, energia: 1, stress: 5 })).toBe(1);
    expect(calcularProntidao({ sonoHoras: 8, sonoQualidade: 5, energia: 5, stress: 1 })).toBe(10);
  });

  it("dá 4 a um dia fraco, como no exemplo aprovado", () => {
    expect(calcularProntidao({ sonoHoras: 5, sonoQualidade: 2, energia: 2, stress: 4 })).toBe(4);
  });

  it("dá um valor intermédio às respostas do meio", () => {
    expect(calcularProntidao({ sonoHoras: 7, sonoQualidade: 3, energia: 3, stress: 3 })).toBe(6);
  });

  it("distribui as respostas do check-in por toda a escala", () => {
    const notas = [1, 2, 3, 4, 5];
    const resultados = new Set<number>();
    for (const sonoHoras of [3, 5, 7, 9])
      for (const sonoQualidade of notas)
        for (const energia of notas)
          for (const stress of notas)
            resultados.add(calcularProntidao({ sonoHoras, sonoQualidade, energia, stress }));
    expect([...resultados].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});
