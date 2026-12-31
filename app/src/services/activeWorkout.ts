import AsyncStorage from "@react-native-async-storage/async-storage";
import type { Cronometro } from "../utils/cronometro";
import type { ExercicioAtivo } from "../utils/series";

/** Treino por terminar, guardado neste telemóvel para sobreviver ao fecho da app. */
export interface TreinoEmCurso {
  treinoId: number;
  nome: string;
  exercicios: ExercicioAtivo[];
  cronometro: Cronometro;
}

const chave = (userId: string) => `@golift:treino-em-curso:${userId}`;

export const activeWorkout = {
  async ler(userId: string): Promise<TreinoEmCurso | null> {
    try {
      const treino = JSON.parse((await AsyncStorage.getItem(chave(userId))) ?? "null");
      return treino?.treinoId && treino.exercicios?.length && treino.cronometro ? treino : null;
    } catch {
      return null;
    }
  },

  async guardar(userId: string, treino: TreinoEmCurso): Promise<void> {
    await AsyncStorage.setItem(chave(userId), JSON.stringify(treino)).catch(() => {});
  },

  async apagar(userId: string): Promise<void> {
    await AsyncStorage.removeItem(chave(userId)).catch(() => {});
  },
};
