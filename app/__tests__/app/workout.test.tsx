import React from "react";
import { Alert, AppState } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { router } from "expo-router";
import WorkoutActive from "../../src/app/workout/[id]";
import { activeWorkout } from "../../src/services/activeWorkout";
import { metricsApi, workoutApi, xpApi } from "../../src/services/api";

jest.mock("expo-router", () => ({
  router: { back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => ({ id: "5" }),
}));
jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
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
let mockUser: { id: string } | null = { id: "u1" };
jest.mock("../../src/contexts/AuthContext", () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock("../../src/styles/theme", () => {
  const { darkTheme, typography } = jest.requireActual("../../src/styles/themes");
  return { useTheme: () => darkTheme, useThemePreference: () => ({ isDark: true }), typography };
});
jest.mock("../../src/hooks/useAndroidInsets", () => ({ useAndroidInsets: () => ({ safeTop: 0 }) }));
jest.mock("../../src/services/api", () => ({
  workoutApi: { getUserWorkouts: jest.fn(), getWorkoutExercises: jest.fn(), saveSession: jest.fn() },
  metricsApi: { getHistory: jest.fn(), getSessionDetails: jest.fn(), getCargasMaximas: jest.fn() },
  xpApi: { creditar: jest.fn() },
  planoApi: { getPlan: jest.fn().mockResolvedValue(null) },
}));

const api = { ...workoutApi, ...metricsApi, ...xpApi } as unknown as Record<string, jest.Mock>;

function carregarNoAlerta(botao: string) {
  const [, , botoes] = (Alert.alert as jest.Mock).mock.lastCall;
  return act(async () => botoes.find((b: any) => b.text === botao).onPress());
}

describe("ecrã de treino", () => {
  let mudarEstadoDaApp: (estado: any) => void;

  beforeEach(async () => {
    mockUser = { id: "u1" };
    await activeWorkout.apagar("u1");
    jest.useFakeTimers();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    jest.spyOn(AppState, "addEventListener").mockImplementation((_, ouvinte) => {
      mudarEstadoDaApp = ouvinte;
      return { remove: jest.fn() } as any;
    });
    api.getUserWorkouts.mockResolvedValue([{ id_treino: 5, nome: "Peito" }]);
    api.getWorkoutExercises.mockResolvedValue({ exercicios: [{ id: 7, nome: "Supino" }] });
    api.getHistory.mockResolvedValue([{ id_sessao: 1, id_treino: 5 }]);
    api.getSessionDetails.mockResolvedValue({
      exercicios: [{ id_exercicio: 7, series: [{ numero_serie: 1, repeticoes: 8, peso: 62.5 }] }],
    });
    api.getCargasMaximas.mockResolvedValue({});
    api.saveSession.mockResolvedValue({ id_sessao: 2 });
    api.creditar.mockResolvedValue({ xp: 50, nivel: 1 });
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

  function passarEmSegundoPlano(ms: number) {
    act(() => mudarEstadoDaApp("background"));
    jest.setSystemTime(Date.now() + ms);
    act(() => mudarEstadoDaApp("active"));
  }

  it("continua a contar o treino com a app em segundo plano", async () => {
    render(<WorkoutActive />);
    await peso();
    passarEmSegundoPlano(25 * 60_000);
    expect(screen.getByText("25:00")).toBeTruthy();
  });

  it("mantém a pausa manual ao voltar à app", async () => {
    render(<WorkoutActive />);
    await peso();
    fireEvent.press(screen.getByLabelText("Pausar treino"));
    passarEmSegundoPlano(25 * 60_000);
    expect(screen.getByText("00:00")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("Retomar treino"));
    act(() => jest.advanceTimersByTime(5000));
    expect(screen.getByText("00:05")).toBeTruthy();
  });

  it("mostra o descanso, ajusta-o e deixa saltar", async () => {
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    expect(screen.getByText("90")).toBeTruthy();
    act(() => jest.advanceTimersByTime(18_000));
    // O ecrã atualiza de segundo a segundo, por isso pode estar até 1 s atrasado.
    const restante = Number(screen.getByText(/^7[23]$/).props.children);
    fireEvent.press(screen.getByText("+15s"));
    expect(screen.getByText(String(restante + 15))).toBeTruthy();
    fireEvent.press(screen.getByText("-15s"));
    expect(screen.getByText(String(restante))).toBeTruthy();
    fireEvent.press(screen.getByText("Saltar"));
    expect(screen.queryByText("Descanso")).toBeNull();
  });

  it("termina o descanso que acabou em segundo plano", async () => {
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    passarEmSegundoPlano(2 * 60_000);
    expect(screen.queryByText("Descanso")).toBeNull();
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

  it("retoma o treino depois de a app fechar", async () => {
    const { unmount } = render(<WorkoutActive />);
    fireEvent.changeText(await peso(), "80");
    concluirSerie();
    await act(async () => {});
    unmount();
    jest.setSystemTime(Date.now() + 10 * 60_000);
    api.getWorkoutExercises.mockResolvedValue({ exercicios: [] }); // sem rede

    render(<WorkoutActive />);
    expect((await peso()).props.value).toBe("80");
    expect(screen.getByLabelText("Marcar como não concluída")).toBeTruthy();
    expect(screen.getByText(/^10:0\d$/)).toBeTruthy();
  });

  it("mantém o treino guardado se a sessão da conta terminar a meio", async () => {
    render(<WorkoutActive />);
    fireEvent.changeText(await peso(), "80");
    await act(async () => {});
    mockUser = null;
    screen.rerender(<WorkoutActive />);
    await act(async () => {});
    expect((await activeWorkout.ler("u1"))?.exercicios[0].series[0].peso).toBe("80");
  });

  it("apaga o treino em curso depois de o gravar", async () => {
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    await concluirTreino();
    await act(async () => jest.advanceTimersByTime(1000));
    expect(await activeWorkout.ler("u1")).toBeNull();
  });

  it("mantém o treino em curso se a gravação falhar", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    api.saveSession.mockRejectedValue(new Error("sem rede"));
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    await concluirTreino();
    expect(await activeWorkout.ler("u1")).not.toBeNull();
  });

  it("apaga o treino em curso ao cancelar", async () => {
    render(<WorkoutActive />);
    await peso();
    fireEvent.press(screen.getByLabelText("Cancelar treino"));
    await carregarNoAlerta("Cancelar");
    expect(await activeWorkout.ler("u1")).toBeNull();
  });

  it("avisa antes de substituir outro treino em curso", async () => {
    const outro = {
      treinoId: 9,
      nome: "Pernas",
      exercicios: [{ id: 1, nome: "Agachamento", series: [] }],
      cronometro: { inicio: 0, pausadoMs: 0, pausadoEm: null },
    };
    await activeWorkout.guardar("u1", outro);
    render(<WorkoutActive />);
    await waitFor(() => expect(Alert.alert).toHaveBeenCalled());
    expect(await activeWorkout.ler("u1")).toEqual(outro);
    await carregarNoAlerta("Começar novo");
    await peso();
    await waitFor(async () => expect((await activeWorkout.ler("u1"))?.treinoId).toBe(5));
  });

  it("compara com os recordes anteriores à sessão e credita o XP uma vez", async () => {
    // Depois de gravar, os recordes já incluem a sessão atual.
    api.getCargasMaximas.mockImplementation(async () => ({
      7: api.saveSession.mock.calls.length ? 70 : 62.5,
    }));
    render(<WorkoutActive />);
    fireEvent.changeText(await peso(), "70");
    concluirSerie();
    await concluirTreino();
    await waitFor(() => expect(router.replace).toHaveBeenCalled());

    expect(api.getCargasMaximas).toHaveBeenCalledWith("u1", [7]);
    expect(api.creditar.mock.calls).toEqual([["u1", 25]]);
    expect((router.replace as jest.Mock).mock.lastCall[0].params).toMatchObject({
      xpEarned: "25",
      xpLinhas: JSON.stringify([{ nome: "Supino", motivo: "Novo recorde", xp: 25 }]),
      nivel: "1",
      xpAtual: "50",
    });
  });

  it("ignora uma segunda conclusão enquanto grava", async () => {
    let gravar!: (v: any) => void;
    api.saveSession.mockReturnValue(new Promise((ok) => { gravar = ok; }));
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    fireEvent.press(screen.getByText("Concluir Treino"));
    const concluir = (Alert.alert as jest.Mock).mock.lastCall[2].find((b: any) => b.text === "Concluir").onPress;
    await act(async () => {
      concluir();
      concluir();
    });
    fireEvent.press(screen.getByText("Concluir Treino"));
    expect(Alert.alert).toHaveBeenCalledTimes(1);
    await act(async () => gravar({ id_sessao: 2 }));

    expect(api.saveSession).toHaveBeenCalledTimes(1);
    expect(api.creditar).toHaveBeenCalledTimes(1);
  });

  it("deixa concluir de novo se a gravação falhar", async () => {
    jest.spyOn(console, "error").mockImplementation(() => {});
    api.saveSession.mockRejectedValueOnce(new Error("sem rede"));
    render(<WorkoutActive />);
    await peso();
    concluirSerie();
    await concluirTreino();
    await concluirTreino();
    expect(api.saveSession).toHaveBeenCalledTimes(2);
    expect(api.creditar).toHaveBeenCalledTimes(1);
  });
});
