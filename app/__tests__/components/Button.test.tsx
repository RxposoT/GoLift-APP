import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import { Button } from "../../src/components/ui/Button";
import { darkTheme, lightTheme } from "../../src/styles/themes";

let mockTheme = darkTheme;
jest.mock("../../src/styles/theme", () => ({
  ...jest.requireActual("../../src/styles/themes"),
  useTheme: () => mockTheme,
}));
jest.mock("expo-haptics", () => ({
  impactAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));
jest.mock("@expo/vector-icons", () => ({ Ionicons: "Ionicons" }));

const estilo = () => StyleSheet.flatten(screen.getByRole("button").props.style);
const corDoTexto = (texto: string) => StyleSheet.flatten(screen.getByText(texto).props.style).color;

describe("Button", () => {
  beforeEach(() => {
    mockTheme = darkTheme;
  });

  it.each(["primary", "duo"] as const)("%s é azul cheio, sem contorno nem relevo", (variant) => {
    render(<Button variant={variant}>Repetir</Button>);
    expect(estilo().backgroundColor).toBe(darkTheme.buttonPrimary);
    expect(estilo().borderWidth).toBeUndefined();
    expect(corDoTexto("Repetir")).toBe(darkTheme.onButtonPrimary);
  });

  it.each([
    ["secondary", darkTheme],
    ["secondary", lightTheme],
    ["ghost", darkTheme],
    ["ghost", lightTheme],
  ] as const)("%s usa a cor de texto do tema", (variant, tema) => {
    mockTheme = tema;
    render(<Button variant={variant}>Voltar</Button>);
    expect(estilo().backgroundColor).toBe(tema.backgroundTertiary);
    expect(corDoTexto("Voltar")).toBe(tema.text);
  });

  it("mantém uma altura mínima de toque de 44 pontos", () => {
    render(<Button size="sm">Repetir</Button>);
    expect(estilo().minHeight).toBeGreaterThanOrEqual(44);
  });

  it("não responde quando está desativado ou a carregar", () => {
    const onPress = jest.fn();
    const { rerender } = render(<Button disabled onPress={onPress}>Guardar</Button>);
    fireEvent.press(screen.getByRole("button"));
    rerender(<Button loading onPress={onPress}>Guardar</Button>);
    fireEvent.press(screen.getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
    rerender(<Button onPress={onPress}>Guardar</Button>);
    fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
