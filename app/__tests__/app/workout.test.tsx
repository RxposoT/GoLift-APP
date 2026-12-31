import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import WorkoutActive from "../../src/app/workout/[id]";
import { metricsApi, workoutApi } from "../../src/services/api";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "5" }),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));
jest.mock("posthog-react-native", () => {
  const posthog = { capture: jest.fn() };
  return { usePostHog: () => posthog };
});
jest.mock("../../src/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("../../src/styles/theme", () => {
  const { darkTheme, typography } = jest.requireActual("../../src/styles/themes");
  return { useTheme: () => darkTheme, useThemePreference: () => ({ isDark: true }), typography };
});
jest.mock("../../src/hooks/useAndroidInsets", () => ({ useAndroidInsets: () => ({ safeTop: 0 }) }));
jest.mock("../../src/services/api", () => ({
  workoutApi: { getUserWorkouts: jest.fn(), getWorkoutExercises: jest.fn(), saveSession: jest.fn() },
  metricsApi: { getHistory: jest.fn(), getSessionDetails: jest.fn(), getRecords: jest.fn() },
  planoApi: { getPlan: jest.fn().mockResolvedValue(null) },
}));

const api = { ...workoutApi, ...metricsApi } as unknown as Record<string, jest.Mock>;

function carregarNoAlerta(botao: string) {
  const [, , botoes] = (Alert.alert as jest.Mock).mock.lastCall;
  return act(async () => botoes.find((b: any) => b.text === botao).onPress());
}

describe("ecrã de treino", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    api.getUserWorkouts.mockResolvedValue([{ id_treino: 5, nome: "Peito" }]);
    api.getWorkoutExercises.mockResolvedValue({ exercicios: [{ id: 7, nome: "Supino" }] });
    api.getHistory.mockResolvedValue([{ id_sessao: 1, id_treino: 5 }]);
    api.getSessionDetails.mockResolvedValue({
      exercicios: [{ id_exercicio: 7, series: [{ numero_serie: 1, repeticoes: 8, peso: 62.5 }] }],
    });
    api.getRecords.mockResolvedValue([]);
    api.saveSession.mockResolvedValue({ id_sessao: 2 });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  const peso = () => screen.findByLabelText("Peso para série 1 de Supino");
  const concluirSerie = () => fireEvent.press(screen.getAllByLabelText("Marcar como concluída")[0]);

  async function concluirTreino() {
    fireEvent.press(screen.getByText("Concluir Treino"));
    await carregarNoAlerta("Concluir");
    await waitFor(() => expect(api.saveSession).toHaveBeenCalled());
    return api.saveSession.mock.lastCall[3];
  }

  it("mostra e usa as cargas da última vez", async () => {
    render(<WorkoutActive />);
    expect((await peso()).props.placeholder).toBe("62,5");
    concluirSerie();
    expect(await concluirTreino()).toEqual([
      { id_exercicio: 7, numero_serie: 1, repeticoes: 8, peso: 62.5 },
    ]);
  });

  it.each(["22,5", "22.5"])("guarda as décimas de %s", async (texto) => {
    render(<WorkoutActive />);
    fireEvent.changeText(await peso(), texto);
    expect((await peso()).props.value).toBe("22,5");
    concluirSerie();
    expect((await concluirTreino())[0].peso).toBe(22.5);
  });

  const placeholders = () =>
    [1, 2, 3].map((n) => screen.getByLabelText(`Peso para série ${n} de Supino`).props.placeholder);

  function ultimaVez(...series: [number, number, number][]) {
    api.getSessionDetails.mockResolvedValue({
      exercicios: [
        {
          id_exercicio: 7,
          series: series.map(([numero_serie, peso, repeticoes]) => ({ numero_serie, peso, repeticoes })),
        },
      ],
    });
  }

  it("mantém a carga anterior de cada série ao concluir a de cima", async () => {
    ultimaVez([1, 60, 10], [2, 62.5, 8], [3, 65, 6]);
    render(<WorkoutActive />);
    await peso();
    for (let i = 0; i < 3; i++) {
      concluirSerie();
      act(() => jest.advanceTimersByTime(200));
    }
    expect((await concluirTreino()).map((s: any) => [s.peso, s.repeticoes])).toEqual([
      [60, 10],
      [62.5, 8],
      [65, 6],
    ]);
  });

  it("copia a série concluída para a seguinte quando esta não tem dados anteriores", async () => {
    ultimaVez([1, 60, 10]);
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    act(() => jest.advanceTimersByTime(200));
    expect(screen.getByLabelText("Peso para série 2 de Supino").props.value).toBe("60");
  });

  it("associa as cargas anteriores pelo número da série", async () => {
    ultimaVez([2, 62.5, 8], [3, 65, 6]);
    render(<WorkoutActive />);
    await peso();
    expect(placeholders()).toEqual(["0", "62,5", "65"]);
  });
});
