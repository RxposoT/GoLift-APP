import { useEffect, useRef } from "react";
import { Animated, Easing, Pressable, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Text } from "../ui";
import { REST_PANEL } from "../../styles/colors";
import { opacity, spacing } from "../../styles/tokens";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const SIZE = 64;
const STROKE = 5;
const RAIO = (SIZE - STROKE) / 2;
const PERIMETRO = 2 * Math.PI * RAIO;

interface RestPanelProps {
  segundos: number;
  total: number;
  onAjustar: (delta: number) => void;
  onSaltar: () => void;
}

function RestRing({ segundos, total }: Pick<RestPanelProps, "segundos" | "total">) {
  const progresso = Math.min(segundos / total, 1);
  const progressAnim = useRef(new Animated.Value(progresso)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progresso,
      duration: 950,
      easing: Easing.linear,
      useNativeDriver: false, // strokeDashoffset não suporta native driver
    }).start();
  }, [progresso, progressAnim]);

  const circulo = { cx: SIZE / 2, cy: SIZE / 2, r: RAIO, stroke: REST_PANEL.ring, strokeWidth: STROKE, fill: "none" };

  return (
    <View style={{ width: SIZE, height: SIZE, alignItems: "center", justifyContent: "center" }}>
      <Svg width={SIZE} height={SIZE} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle {...circulo} strokeOpacity={0.2} />
        <AnimatedCircle
          {...circulo}
          strokeDasharray={PERIMETRO}
          strokeDashoffset={progressAnim.interpolate({ inputRange: [0, 1], outputRange: [PERIMETRO, 0] })}
          strokeLinecap="round"
        />
      </Svg>
      <Text variant="title2" style={{ color: REST_PANEL.text, lineHeight: 26 }}>{segundos}</Text>
      <Text variant="footnote" style={{ color: REST_PANEL.textMuted, fontWeight: "700", lineHeight: 14 }}>seg</Text>
    </View>
  );
}

function Acao({ texto, label, cor, onPress }: { texto: string; label: string; cor: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityRole="button"
      style={({ pressed }) => ({
        height: 44,
        paddingHorizontal: spacing.sm,
        justifyContent: "center",
        opacity: pressed ? opacity.pressed : 1,
      })}
    >
      <Text variant="callout" style={{ color: cor, fontWeight: "700" }}>{texto}</Text>
    </Pressable>
  );
}

/** Contagem do descanso entre séries, por cima do botão de concluir treino. */
export function RestPanel({ segundos, total, onAjustar, onSaltar }: RestPanelProps) {
  const entrada = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(entrada, { toValue: 1, friction: 8, tension: 60, useNativeDriver: true }).start();
  }, [entrada]);

  return (
    <Animated.View
      style={{
        backgroundColor: REST_PANEL.background,
        borderRadius: 24,
        padding: 18,
        marginBottom: spacing.xl,
        alignItems: "center",
        gap: 6,
        opacity: entrada,
        transform: [{ translateY: entrada.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }],
      }}
    >
      <RestRing segundos={segundos} total={total} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
        <Text style={{ color: REST_PANEL.text, fontWeight: "700" }}>Descanso</Text>
        <View style={{ flexDirection: "row", gap: spacing.xs }}>
          <Acao texto="-15s" label="Tirar 15 segundos ao descanso" cor={REST_PANEL.textMuted} onPress={() => onAjustar(-15)} />
          <Acao texto="+15s" label="Adicionar 15 segundos ao descanso" cor={REST_PANEL.textMuted} onPress={() => onAjustar(15)} />
          <Acao texto="Saltar" label="Saltar o descanso" cor={REST_PANEL.text} onPress={onSaltar} />
        </View>
      </View>
    </Animated.View>
  );
}
