import {
  iniciarCronometro,
  pausar,
  retomar,
  segundosDecorridos,
  segundosRestantes,
} from "../../src/utils/cronometro";

const MIN = 60_000;

describe("cronómetro do treino", () => {
  it("conta o tempo pelo relógio", () => {
    expect(segundosDecorridos(iniciarCronometro(0), 37 * MIN)).toBe(37 * 60);
  });

  it("congela durante a pausa e desconta-a ao retomar", () => {
    const pausado = pausar(iniciarCronometro(0), 10 * MIN);
    expect(segundosDecorridos(pausado, 25 * MIN)).toBe(600);
    expect(segundosDecorridos(retomar(pausado, 25 * MIN), 30 * MIN)).toBe(900);
  });

  it("ignora pausar e retomar repetidos", () => {
    const pausado = pausar(iniciarCronometro(0), MIN);
    expect(pausar(pausado, 2 * MIN)).toBe(pausado);
    const ativo = iniciarCronometro(0);
    expect(retomar(ativo, MIN)).toBe(ativo);
  });
});

describe("segundosRestantes", () => {
  it("arredonda para cima e nunca é negativo", () => {
    expect(segundosRestantes(90_000, 17_500)).toBe(73);
    expect(segundosRestantes(90_000, 95_000)).toBe(0);
  });
});
