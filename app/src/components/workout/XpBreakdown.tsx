import { View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Card, Text } from "../ui";
import { STREAK_ORANGE } from "../../styles/colors";
import { useTheme } from "../../styles/theme";
import { iconSize, spacing } from "../../styles/tokens";
import { xpDoNivel, type LinhaXp, type MotivoXp, type NivelXp } from "../../utils/xp";

const ICONES: Record<MotivoXp, keyof typeof Ionicons.glyphMap> = {
  "Primeira vez": "sparkles",
  "Novo recorde": "trophy",
  "Mais carga do que na última vez": "trending-up",
  Concluído: "checkmark",
};

/** Mostra de onde veio o XP do treino e o nível atual. `nivel` é null se o XP não ficou guardado. */
export function XpBreakdown({ linhas, nivel }: { linhas: LinhaXp[]; nivel: NivelXp | null }) {
  const theme = useTheme();
  const cores: Record<MotivoXp, string> = {
    "Primeira vez": theme.accent,
    "Novo recorde": STREAK_ORANGE,
    "Mais carga do que na última vez": theme.accent,
    Concluído: theme.accentGreen,
  };

  return (
    <Card style={{ gap: spacing.md }}>
      {linhas.map((linha, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Ionicons name={ICONES[linha.motivo]} size={iconSize.md} color={cores[linha.motivo]} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "600" }}>{linha.nome}</Text>
            <Text variant="subhead" color="textSecondary">{linha.motivo}</Text>
          </View>
          <Text color="accentGreen" style={{ fontWeight: "700" }}>{`+${linha.xp}`}</Text>
        </View>
      ))}
      {nivel ? (
        <View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 6 }}>
            <Text variant="footnote" color="textSecondary" style={{ fontWeight: "700" }}>{`Nível ${nivel.nivel}`}</Text>
            <Text variant="footnote" color="textSecondary">{`${nivel.xp}/${xpDoNivel(nivel.nivel)} XP`}</Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.backgroundTertiary, overflow: "hidden" }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.accent, width: `${(nivel.xp / xpDoNivel(nivel.nivel)) * 100}%` }} />
          </View>
        </View>
      ) : (
        <Text variant="subhead" color="textSecondary">Não foi possível guardar o XP deste treino.</Text>
      )}
    </Card>
  );
}
