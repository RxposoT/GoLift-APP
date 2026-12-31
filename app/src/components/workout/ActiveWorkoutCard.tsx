import { useCallback, useState } from "react";
import { Alert, Pressable, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Button, Card, Text } from "../ui";
import { activeWorkout, type TreinoEmCurso } from "../../services/activeWorkout";
import { useTheme } from "../../styles/theme";
import { iconSize, opacity, spacing } from "../../styles/tokens";
import { segundosDecorridos } from "../../utils/cronometro";
import { formatTime } from "../../utils/format";

/** Cartão do Início para retomar um treino que ficou por terminar. */
export function ActiveWorkoutCard({ userId }: { userId: string }) {
  const theme = useTheme();
  const [treino, setTreino] = useState<TreinoEmCurso | null>(null);

  useFocusEffect(
    useCallback(() => {
      let ativo = true;
      activeWorkout.ler(userId).then((t) => {
        if (ativo) setTreino(t);
      });
      return () => {
        ativo = false;
      };
    }, [userId])
  );

  if (!treino) return null;

  const series = treino.exercicios.flatMap((ex) => ex.series);
  const feitas = series.filter((s) => s.concluida).length;
  const tempo = formatTime(segundosDecorridos(treino.cronometro, Date.now()));

  function descartar() {
    Alert.alert("Descartar treino", "Tens a certeza? Todo o progresso será perdido.", [
      { text: "Voltar", style: "cancel" },
      {
        text: "Descartar",
        style: "destructive",
        onPress: async () => {
          await activeWorkout.apagar(userId);
          setTreino(null);
        },
      },
    ]);
  }

  return (
    <Card style={{ marginHorizontal: spacing.xl, borderWidth: 2, borderColor: theme.accent, gap: 14 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: theme.accent, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="barbell" size={iconSize.md} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text variant="subhead" color="accent" style={{ fontWeight: "600" }}>Treino em curso</Text>
          <Text variant="headline" numberOfLines={1}>{treino.nome}</Text>
          <Text variant="subhead" color="textSecondary">
            {`${feitas} de ${series.length} séries feitas · ${tempo}`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Button
          variant="duo"
          onPress={() => router.push({ pathname: "/workout/[id]", params: { id: treino.treinoId } })}
          style={{ flex: 1 }}
        >
          Retomar
        </Button>
        <Pressable
          onPress={descartar}
          accessibilityRole="button"
          style={({ pressed }) => ({
            height: 48,
            paddingHorizontal: spacing.lg,
            justifyContent: "center",
            opacity: pressed ? opacity.pressed : 1,
          })}
        >
          <Text color="textSecondary" style={{ fontWeight: "600" }}>Descartar</Text>
        </Pressable>
      </View>
    </Card>
  );
}
