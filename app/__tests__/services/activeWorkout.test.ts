import AsyncStorage from "@react-native-async-storage/async-storage";
import { activeWorkout, type TreinoEmCurso } from "../../src/services/activeWorkout";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

const treino: TreinoEmCurso = {
  treinoId: 5,
  nome: "Peito",
  exercicios: [
    { id: 7, nome: "Supino", series: [{ numero: 1, repeticoes: "8", peso: "62,5", concluida: true }] },
  ],
  cronometro: { inicio: 0, pausadoMs: 0, pausadoEm: null },
};

describe("activeWorkout", () => {
  beforeEach(() => AsyncStorage.clear());

  it("guarda e lê o treino em curso", async () => {
    await activeWorkout.guardar("u1", treino);
    expect(await activeWorkout.ler("u1")).toEqual(treino);
  });

  it("não mostra o treino de outra conta", async () => {
    await activeWorkout.guardar("u1", treino);
    expect(await activeWorkout.ler("u2")).toBeNull();
  });

  it("apaga o treino", async () => {
    await activeWorkout.guardar("u1", treino);
    await activeWorkout.apagar("u1");
    expect(await activeWorkout.ler("u1")).toBeNull();
  });

  it("ignora dados ilegíveis", async () => {
    await activeWorkout.guardar("u1", treino);
    const [chave] = await AsyncStorage.getAllKeys();
    await AsyncStorage.setItem(chave, "{");
    expect(await activeWorkout.ler("u1")).toBeNull();
    await AsyncStorage.setItem(chave, "{}");
    expect(await activeWorkout.ler("u1")).toBeNull();
  });
});
