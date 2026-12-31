import React from "react";
import { render, screen } from "@testing-library/react-native";
import WorkoutFeedback from "../../src/app/workout/feedback";

let mockParams: Record<string, string>;
const mockFrom = jest.fn();

jest.mock("expo-router", () => ({
  router: { replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
const mockHaptics = { notificationAsync: jest.fn(), impactAsync: jest.fn(), ImpactFeedbackStyle: {}, NotificationFeedbackType: {} };
jest.mock("expo-haptics", () => mockHaptics);
jest.mock("posthog-react-native", () => ({ usePostHog: () => ({ capture: jest.fn() }) }));
jest.mock("../../src/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
jest.mock("../../src/styles/theme", () => {
  const { darkTheme, typography } = jest.requireActual("../../src/styles/themes");
  return { useTheme: () => darkTheme, useThemePreference: () => ({ isDark: true }), typography };
});
jest.mock("../../src/hooks/useAndroidInsets", () => ({ useAndroidInsets: () => ({ safeTop: 0, paddingBottom: 0 }) }));
jest.mock("../../src/lib/supabase", () => ({ supabase: { from: (...a: any[]) => mockFrom(...a) } }));
const mockPlano = jest.fn();
jest.mock("../../src/services/api", () => ({
  planoApi: { getUserPlan: () => mockPlano() },
  metricsApi: { getHistory: jest.fn().mockResolvedValue([]) },
}));

describe("resumo do treino", () => {
  beforeEach(() => {
    mockParams = {
      nome: "Peito",
      xpEarned: "25",
      xpLinhas: JSON.stringify([{ nome: "Supino", motivo: "Novo recorde", xp: 25 }]),
      nivel: "1",
      xpAtual: "50",
    };
    mockPlano.mockResolvedValue({ plano: "free" });
  });

  it("mostra a origem do XP e o nível nas contas grátis", async () => {
    render(<WorkoutFeedback />);
    expect(await screen.findByText("Novo recorde")).toBeTruthy();
    expect(screen.getByText("Nível 1")).toBeTruthy();
    expect(screen.getByText("50/100 XP")).toBeTruthy();
  });

  it("diz quando o XP não ficou guardado", async () => {
    mockParams = { ...mockParams, nivel: "", xpAtual: "" };
    render(<WorkoutFeedback />);
    expect(await screen.findByText("Não foi possível guardar o XP deste treino.")).toBeTruthy();
  });

  it("não volta a creditar o XP ao abrir o resumo premium", async () => {
    mockPlano.mockResolvedValue({ plano: "pago" });
    render(<WorkoutFeedback />);
    expect(await screen.findByText("Como te sentiste?")).toBeTruthy();
    expect(mockFrom).not.toHaveBeenCalled();
  });
});
