import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { router } from "expo-router";
import { ActiveWorkoutCard } from "../../src/components/workout/ActiveWorkoutCard";
import { activeWorkout } from "../../src/services/activeWorkout";

jest.mock("expo-router", () => ({
  router: { push: jest.fn() },
  useFocusEffect: (efeito: () => void) => jest.requireActual("react").useEffect(efeito, [efeito]),
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({ impactAsync: jest.fn(), ImpactFeedbackStyle: {} }));
jest.mock("../../src/styles/theme", () => {
  const { darkTheme, typography } = jest.requireActual("../../src/styles/themes");
  return { useTheme: () => darkTheme, useThemePreference: () => ({ isDark: true }), typography };
});
jest.mock("../../src/services/activeWorkout", () => ({
  activeWorkout: { ler: jest.fn(), apagar: jest.fn().mockResolvedValue(undefined) },
}));

const ler = activeWorkout.ler as jest.Mock;
const serie = (concluida: boolean) => ({ numero: 1, repeticoes: "8", peso: "60", concluida });

describe("ActiveWorkoutCard", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
    ler.mockResolvedValue({
      treinoId: 5,
      nome: "Peito e tríceps",
      exercicios: [{ id: 7, nome: "Supino", series: [serie(true), serie(true), serie(false)] }],
      cronometro: { inicio: Date.now() - 24 * 60_000, pausadoMs: 0, pausadoEm: null },
    });
  });

  it("não mostra nada sem treino em curso", async () => {
    ler.mockResolvedValue(null);
    render(<ActiveWorkoutCard userId="u1" />);
    await act(async () => {});
    expect(screen.toJSON()).toBeNull();
  });

  it("resume o treino e retoma-o", async () => {
    render(<ActiveWorkoutCard userId="u1" />);
    expect(await screen.findByText("Peito e tríceps")).toBeTruthy();
    expect(screen.getByText("2 de 3 séries feitas · 24 min")).toBeTruthy();
    fireEvent.press(screen.getByText("Retomar"));
    expect(router.push).toHaveBeenCalledWith({ pathname: "/workout/[id]", params: { id: 5 } });
  });

  it("só descarta depois de confirmar", async () => {
    render(<ActiveWorkoutCard userId="u1" />);
    fireEvent.press(await screen.findByText("Descartar"));
    expect(activeWorkout.apagar).not.toHaveBeenCalled();
    const botoes = (Alert.alert as jest.Mock).mock.lastCall[2];
    await act(async () => botoes.find((b: any) => b.text === "Descartar").onPress());
    expect(activeWorkout.apagar).toHaveBeenCalledWith("u1");
    expect(screen.queryByText("Peito e tríceps")).toBeNull();
  });
});
