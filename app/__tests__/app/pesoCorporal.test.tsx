import React from "react";
import { Alert } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import EditProfile from "../../src/app/edit-profile";
import Register from "../../src/app/register";
import { userApi } from "../../src/services/api";

const mockRegister = jest.fn();
const mockUser = { id: "u1", nome: "Atleta" };

jest.mock("expo-router", () => ({ router: { back: jest.fn() }, Link: ({ children }: any) => children }));
jest.mock("@expo/vector-icons", () => ({ Ionicons: () => null }));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: {},
  NotificationFeedbackType: {},
}));
jest.mock("../../src/contexts/AuthContext", () => ({
  useAuth: () => ({ user: mockUser, register: mockRegister }),
}));
jest.mock("../../src/styles/theme", () => {
  const { darkTheme, typography } = jest.requireActual("../../src/styles/themes");
  return { useTheme: () => darkTheme, useThemePreference: () => ({ isDark: true }), typography };
});
jest.mock("../../src/hooks/useAndroidInsets", () => ({
  useAndroidInsets: () => ({ safeTop: 0, safeBottom: 0, paddingTop: 0, paddingBottom: 0 }),
}));
jest.mock("../../src/services/api", () => ({
  userApi: { getProfile: jest.fn(), updateProfile: jest.fn() },
}));

const escrever = (campo: string, texto: string) =>
  fireEvent.changeText(screen.getByPlaceholderText(campo), texto);

describe("peso corporal com vírgula", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(Alert, "alert").mockImplementation(() => {});
  });

  function preencherAteAoObjetivo(peso: string) {
    render(<Register />);
    escrever("O teu nome", "Atleta");
    escrever("exemplo@email.com", "atleta@exemplo.pt");
    escrever("Mínimo 8 caracteres", "Treino2026!");
    fireEvent.press(screen.getByText("Continuar"));
    escrever("Idade", "28");
    escrever("Peso (kg)", peso);
    escrever("Altura (cm)", "178");
    fireEvent.press(screen.getByText("Continuar"));
  }

  it("aceita o peso e o peso alvo no registo", async () => {
    preencherAteAoObjetivo("72,5");
    fireEvent.press(screen.getByText("Perder Peso"));
    escrever("Peso alvo", "68,5");
    await act(async () => fireEvent.press(screen.getByText("Criar conta")));
    expect(mockRegister).toHaveBeenCalledWith(expect.objectContaining({ peso: 72.5, pesoAlvo: 68.5 }));
  });

  it("continua a recusar um peso inválido", () => {
    preencherAteAoObjetivo("abc");
    expect(Alert.alert).toHaveBeenCalledWith("Erro", "Insere um peso válido");
  });

  it("mostra e guarda as décimas ao editar o perfil", async () => {
    (userApi.getProfile as jest.Mock).mockResolvedValue({ nome: "Atleta", peso: 71.5 });
    render(<EditProfile />);
    expect((await screen.findByPlaceholderText("Ex: 70")).props.value).toBe("71,5");
    escrever("Ex: 70", "72,5");
    fireEvent.press(screen.getByText("Guardar"));
    await waitFor(() =>
      expect(userApi.updateProfile).toHaveBeenCalledWith("u1", expect.objectContaining({ peso: 72.5 }))
    );
  });
});
