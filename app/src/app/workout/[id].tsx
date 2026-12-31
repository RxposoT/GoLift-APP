import { useState, useEffect, useRef, useCallback, memo } from "react";
import {
  View,
  TextInput,
  Alert,
  ActivityIndicator,
  Pressable,
  AppState,
  Animated,
  Easing,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { usePostHog } from "posthog-react-native";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../styles/theme";
import { Text, Button } from "../../components/ui";
import { RestPanel } from "../../components/workout/RestPanel";
import { useAndroidInsets } from "../../hooks/useAndroidInsets";
import { workoutApi, metricsApi, planoApi } from "../../services/api";
import { activeWorkout } from "../../services/activeWorkout";
import {
  iniciarCronometro,
  pausar,
  retomar,
  segundosDecorridos,
  segundosRestantes,
} from "../../utils/cronometro";
import { parsePeso, seriesAnteriores, type ExercicioAtivo, type Serie } from "../../utils/series";

// ─────────────────────────────────────────────────────────────
// Linha de série — isolada num componente próprio para que o
// estado de foco de cada input não obrigue a re-renderizar a
// lista inteira de exercícios a cada toque de tecla.
// ─────────────────────────────────────────────────────────────
interface SerieRowProps {
  serie: Serie;
  index: number;
  exercicioNome: string;
  prevPeso: string;
  prevReps: string;
  hasPrevious: boolean;
  theme: any;
  onChangeValor: (campo: "peso" | "repeticoes", valor: string) => void;
  onToggleConcluida: () => void;
}

const SerieRow = memo(function SerieRow({
  serie,
  index,
  exercicioNome,
  prevPeso,
  prevReps,
  hasPrevious,
  theme,
  onChangeValor,
  onToggleConcluida,
}: SerieRowProps) {
  const [focusedPeso, setFocusedPeso] = useState(false);
  const [focusedReps, setFocusedReps] = useState(false);
  const checkScale = useRef(new Animated.Value(1)).current;

  function handleTogglePress() {
    Animated.sequence([
      Animated.timing(checkScale, {
        toValue: 1.2,
        duration: 90,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.spring(checkScale, {
        toValue: 1,
        friction: 4,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
    onToggleConcluida();
  }

  const isFilled = serie.peso && serie.repeticoes;

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: serie.concluida
          ? (theme.accentGreen || "#34C759") + "12"
          : theme.backgroundSecondary,
        borderRadius: 12,
        marginBottom: 4,
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderWidth: 1,
        borderColor: serie.concluida
          ? (theme.accentGreen || "#34C759") + "40"
          : "transparent",
      }}
    >
      {/* Número da série */}
      <View style={{ width: 32, alignItems: "center" }}>
        <Text style={{ color: serie.concluida ? theme.accentGreen || "#34C759" : theme.textTertiary, fontSize: 13, fontWeight: "700" }}>
          {serie.numero || index + 1}
        </Text>
      </View>

      {/* Peso */}
      <View style={{ flex: 1, paddingRight: 6 }}>
        <TextInput
          style={{
            backgroundColor: theme.background,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 9,
            color: theme.text,
            fontSize: 16,
            fontWeight: "700",
            textAlign: "center",
            borderWidth: 1.5,
            borderColor: focusedPeso ? theme.accent : theme.backgroundTertiary,
          }}
          placeholder={hasPrevious ? prevPeso : "0"}
          placeholderTextColor={hasPrevious ? theme.accent + "80" : theme.textTertiary}
          keyboardType="decimal-pad"
          value={serie.peso}
          onChangeText={(val) => onChangeValor("peso", val.replace(".", ","))}
          onFocus={() => setFocusedPeso(true)}
          onBlur={() => setFocusedPeso(false)}
          accessibilityLabel={`Peso para série ${index + 1} de ${exercicioNome}`}
        />
      </View>

      {/* Repetições */}
      <View style={{ flex: 1, paddingHorizontal: 6 }}>
        <TextInput
          style={{
            backgroundColor: theme.background,
            borderRadius: 10,
            paddingHorizontal: 10,
            paddingVertical: 9,
            color: theme.text,
            fontSize: 16,
            fontWeight: "700",
            textAlign: "center",
            borderWidth: 1.5,
            borderColor: focusedReps ? theme.accent : theme.backgroundTertiary,
          }}
          placeholder={hasPrevious ? prevReps : "0"}
          placeholderTextColor={hasPrevious ? theme.accent + "80" : theme.textTertiary}
          keyboardType="number-pad"
          value={serie.repeticoes}
          onChangeText={(val) => onChangeValor("repeticoes", val)}
          onFocus={() => setFocusedReps(true)}
          onBlur={() => setFocusedReps(false)}
          accessibilityLabel={`Repetições para série ${index + 1} de ${exercicioNome}`}
        />
      </View>

      {/* Checkbox */}
      <Pressable
        onPress={handleTogglePress}
        accessibilityLabel={serie.concluida ? "Marcar como não concluída" : "Marcar como concluída"}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: serie.concluida }}
        style={{ width: 40, alignItems: "center", justifyContent: "center", paddingVertical: 4 }}
      >
        <Animated.View style={{ transform: [{ scale: checkScale }] }}>
          <Ionicons
            name={serie.concluida ? "checkmark-circle" : "ellipse-outline"}
            size={28}
            color={serie.concluida ? theme.accentGreen || "#34C759" : theme.textTertiary}
          />
        </Animated.View>
      </Pressable>
    </View>
  );
});

export default function WorkoutActive() {
  const theme = useTheme();
  const { safeTop } = useAndroidInsets();
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const posthog = usePostHog();

  const [loading, setLoading] = useState(true);
  const [workout, setWorkout] = useState<any>(null);
  const [exercicios, setExercicios] = useState<ExercicioAtivo[]>([]);
  const [agora, setAgora] = useState(() => Date.now());
  const [cronometro, setCronometro] = useState(() => iniciarCronometro(agora));
  const [descansoAte, setDescansoAte] = useState<number | null>(null);
  const [restDefault, setRestDefault] = useState(90);

  const timerPaused = cronometro.pausadoEm !== null;
  const tempoDecorrido = segundosDecorridos(cronometro, agora);
  const restTimer = descansoAte === null ? null : segundosRestantes(descansoAte, agora);

  const terminadoRef = useRef(false);

  // Animações
  const contentFade = useRef(new Animated.Value(0)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const pulseLoopRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    retomarOuCarregar();
    planoApi
      .getPlan(user!.id)
      .then((d: any) => {
        if (d?.descanso_segundos) setRestDefault(d.descanso_segundos);
      })
      .catch(() => {});
    // O tempo vem do relógio: ao voltar à app basta voltar a ler a hora.
    const atualizarHora = () => setAgora(Date.now());
    const tick = setInterval(atualizarHora, 1000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") atualizarHora();
    });
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, []);

  // Fade-in do conteúdo assim que o treino termina de carregar
  useEffect(() => {
    if (!loading) {
      Animated.timing(contentFade, {
        toValue: 1,
        duration: 280,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }).start();
    }
  }, [loading]);

  // Ponto pulsante junto ao timer — só ativo enquanto o treino corre
  useEffect(() => {
    if (!timerPaused) {
      pulseLoopRef.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 0.3, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      );
      pulseLoopRef.current.start();
    } else {
      pulseLoopRef.current?.stop();
      pulseAnim.setValue(1);
    }
    return () => pulseLoopRef.current?.stop();
  }, [timerPaused]);

  useEffect(() => {
    if (restTimer === 0) {
      setDescansoAte(null);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  }, [restTimer]);

  function togglePause() {
    const hora = Date.now();
    setAgora(hora);
    setCronometro((c) => (c.pausadoEm === null ? pausar(c, hora) : retomar(c, hora)));
  }

  // Guarda o treino a cada alteração, para o poder retomar se a app fechar
  useEffect(() => {
    if (!user?.id || exercicios.length === 0 || terminadoRef.current) return;
    activeWorkout.guardar(user.id, {
      treinoId: Number(id),
      nome: workout?.nome || "Treino",
      exercicios,
      cronometro,
    });
  }, [exercicios, cronometro, workout?.nome, id, user?.id]);

  async function terminarTreinoEmCurso() {
    terminadoRef.current = true;
    await activeWorkout.apagar(user!.id);
  }

  async function retomarOuCarregar() {
    const emCurso = await activeWorkout.ler(user!.id);
    if (!emCurso) return loadWorkout();
    if (emCurso.treinoId !== Number(id)) {
      Alert.alert(
        "Treino em curso",
        `Tens o treino "${emCurso.nome}" por terminar. Se começares um novo, perdes esse progresso.`,
        [
          { text: "Voltar", style: "cancel", onPress: () => router.back() },
          { text: "Começar novo", style: "destructive", onPress: comecarNovo },
        ],
        { cancelable: false }
      );
      return;
    }
    setWorkout({ nome: emCurso.nome });
    setExercicios(emCurso.exercicios);
    setCronometro(emCurso.cronometro);
    setAgora(Date.now());
    setLoading(false);
  }

  function comecarNovo() {
    const hora = Date.now();
    setAgora(hora);
    setCronometro(iniciarCronometro(hora));
    return loadWorkout();
  }

  async function loadWorkout() {
    try {
      const allWorkouts = await workoutApi.getUserWorkouts(user!.id).catch(() => []);
      const currentWorkout = allWorkouts.find((w: any) => w.id_treino === Number(id));
      if (currentWorkout) setWorkout(currentWorkout);

      const response = await workoutApi.getWorkoutExercises(Number(id)).catch(() => ({ exercicios: [] }));
      const exerciciosDoTreino: any[] = response?.exercicios || [];
      if (exerciciosDoTreino.length === 0) {
        Alert.alert("Aviso", "Este treino não tem exercícios definidos.");
      }

      let previousWorkoutData: any = null;
      const history = await metricsApi.getHistory(user!.id).catch(() => []);
      const thisTreinoSession = Array.isArray(history)
        ? history.find((s: any) => s.id_treino === Number(id))
        : null;
      if (thisTreinoSession?.id_sessao) {
        previousWorkoutData = await metricsApi.getSessionDetails(thisTreinoSession.id_sessao).catch(() => null);
      }

      const exerciciosAtivos: ExercicioAtivo[] = exerciciosDoTreino.map((ex: any) => {
        return {
          id: ex.id,
          nome: ex.nome,
          previousSeries: seriesAnteriores(previousWorkoutData, ex.id),
          series: [
            { numero: 1, repeticoes: "", peso: "", concluida: false },
            { numero: 2, repeticoes: "", peso: "", concluida: false },
            { numero: 3, repeticoes: "", peso: "", concluida: false },
          ],
        };
      });

      posthog.capture("workout_started", {
        workout_id: Number(id),
        workout_name: currentWorkout?.nome || "Desconhecido",
      });
      setExercicios(exerciciosAtivos);
    } catch (error) {
      console.error("Erro ao carregar treino:", error);
      Alert.alert("Erro", "Não foi possível carregar o treino");
      router.back();
    } finally {
      setLoading(false);
    }
  }

  function startRestTimer() {
    const hora = Date.now();
    setAgora(hora);
    setDescansoAte(hora + restDefault * 1000);
  }

  function skipRestTimer() {
    setDescansoAte(null);
  }

  function ajustarRestTimer(delta: number) {
    setDescansoAte((fim) => (fim === null ? null : fim + delta * 1000));
  }

  function formatarTempo(segundos: number) {
    const horas = Math.floor(segundos / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = segundos % 60;
    if (horas > 0) {
      return `${horas}:${minutos.toString().padStart(2, "0")}:${segs.toString().padStart(2, "0")}`;
    }
    return `${minutos.toString().padStart(2, "0")}:${segs.toString().padStart(2, "0")}`;
  }

  // Séries não concluídas não ficam gravadas, por isso a posição pode não bater certo com o número
  function getSerieAnterior(exercicioId: number, serieIndex: number): Serie | undefined {
    const exercicio = exercicios.find((ex) => ex.id === exercicioId);
    return exercicio?.previousSeries?.find((s) => s.numero === serieIndex + 1);
  }

  function getPlaceholder(exercicioId: number, serieIndex: number, campo: "peso" | "repeticoes"): string {
    return getSerieAnterior(exercicioId, serieIndex)?.[campo] ?? "-";
  }

  function autoFillFromPrevious(exercicioId: number, serieIndex: number) {
    const serie = exercicios.find((ex) => ex.id === exercicioId)?.series[serieIndex];
    const anterior = getSerieAnterior(exercicioId, serieIndex);
    if (!serie || !anterior) return;
    if (!serie.peso) atualizarSerie(exercicioId, serieIndex, "peso", anterior.peso);
    if (!serie.repeticoes) atualizarSerie(exercicioId, serieIndex, "repeticoes", anterior.repeticoes);
  }

  const atualizarSerie = useCallback(
    (exercicioId: number, serieIndex: number, campo: "repeticoes" | "peso", valor: string) => {
      setExercicios((prev) =>
        prev.map((ex: any) =>
          ex.id === exercicioId
            ? {
                ...ex,
                series: ex.series.map((s: any, i: number) => (i === serieIndex ? { ...s, [campo]: valor } : s)),
              }
            : ex
        )
      );
    },
    []
  );

  function toggleSerieConcluida(exercicioId: number, serieIndex: number) {
    const exercicio = exercicios.find((ex) => ex.id === exercicioId);
    const serieAtual = exercicio?.series[serieIndex];
    const isCompleting = serieAtual && !serieAtual.concluida;

    if (isCompleting) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      startRestTimer();

      // Sem dados da última vez, preencher a série seguinte com os valores atuais
      if (exercicio && serieAtual) {
        const nextIndex = serieIndex + 1;
        const nextSerie = exercicio.series[nextIndex];
        if (nextSerie && !nextSerie.peso && !nextSerie.repeticoes && !getSerieAnterior(exercicioId, nextIndex)) {
          // Usar os valores preenchidos ou os do treino anterior
          const pesoParaCopiar = serieAtual.peso || getPlaceholder(exercicioId, serieIndex, "peso");
          const repsParaCopiar = serieAtual.repeticoes || getPlaceholder(exercicioId, serieIndex, "repeticoes");
          if (pesoParaCopiar !== "-" || repsParaCopiar !== "-") {
            setTimeout(() => {
              atualizarSerie(exercicioId, nextIndex, "peso", pesoParaCopiar !== "-" ? pesoParaCopiar : "");
              atualizarSerie(exercicioId, nextIndex, "repeticoes", repsParaCopiar !== "-" ? repsParaCopiar : "");
            }, 100);
          }
        }
      }
    } else {
      skipRestTimer();
    }

    setExercicios((prev) =>
      prev.map((ex: any) =>
        ex.id === exercicioId
          ? {
              ...ex,
              series: ex.series.map((s: any, i: number) => (i === serieIndex ? { ...s, concluida: !s.concluida } : s)),
            }
          : ex
      )
    );
  }

  function adicionarSerie(exercicioId: number) {
    setExercicios((prev) =>
      prev.map((ex: any) =>
        ex.id === exercicioId
          ? {
              ...ex,
              series: [
                ...ex.series,
                { numero: ex.series.length + 1, repeticoes: "", peso: "", concluida: false },
              ],
            }
          : ex
      )
    );
  }

  function cancelarTreino() {
    Alert.alert("Cancelar Treino", "Tens a certeza? Todo o progresso será perdido.", [
      { text: "Continuar Treino", style: "cancel" },
      {
        text: "Cancelar",
        style: "destructive",
        onPress: async () => {
          await terminarTreinoEmCurso();
          router.back();
        },
      },
    ]);
  }

  async function concluirTreino() {
    const temSeriesConcluidas = exercicios.some((ex: any) => ex.series.some((s: any) => s.concluida));
    if (!temSeriesConcluidas) {
      Alert.alert("Atenção", "Completa pelo menos uma série antes de terminar.");
      return;
    }
    Alert.alert("Concluir Treino", "Queres terminar este treino?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Concluir",
        onPress: async () => {
          try {
            const todasAsSeries: { id_exercicio: number; numero_serie: number; repeticoes: number; peso: number }[] = [];
            for (const exercicio of exercicios) {
              for (const serie of exercicio.series.filter((s: any) => s.concluida)) {
                todasAsSeries.push({
                  id_exercicio: exercicio.id,
                  numero_serie: serie.numero,
                  repeticoes: parseInt(serie.repeticoes) || 0,
                  peso: parsePeso(serie.peso),
                });
              }
            }
            
            // Guardar sessão
            const sessionResult = await workoutApi.saveSession(user!.id, Number(id), tempoDecorrido, todasAsSeries);
            await terminarTreinoEmCurso();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

            // Calcular XP Ganho
            let xpEarned = 0;
            const records = await metricsApi.getRecords(user!.id).catch(() => []);
            
            for (const exercicio of exercicios) {
              const completedSets = exercicio.series.filter((s: any) => s.concluida);
              if (completedSets.length === 0) continue;
              
              const currentMaxWeight = Math.max(...completedSets.map((s: any) => parsePeso(s.peso)));
              const exerciseRecord = records.find((r: any) => r.nome_exercicio === exercicio.nome);
              
              if (!exerciseRecord) {
                xpEarned += 20; // Primeira vez
              } else {
                if (currentMaxWeight > (exerciseRecord.peso || 0)) {
                  xpEarned += 25; // Recorde
                } else {
                  const prevMax = exercicio.previousSeries
                    ? Math.max(...exercicio.previousSeries.map((s: any) => parsePeso(s.peso)))
                    : 0;
                  if (prevMax > 0 && currentMaxWeight > prevMax) {
                    xpEarned += 15; // Aumentou carga
                  } else {
                    xpEarned += 10; // Normal
                  }
                }
              }
            }
            
            if (xpEarned === 0) xpEarned = 10; // Garantia mínima

            const volume = todasAsSeries.reduce((acc, s) => acc + s.peso * s.repeticoes, 0);
            const exerciciosPayload = exercicios
              .map((ex) => ({
                nome: ex.nome,
                series: ex.series
                  .filter((s) => s.concluida)
                  .map((s) => ({ reps: parseInt(s.repeticoes) || 0, peso: parsePeso(s.peso) })),
              }))
              .filter((ex) => ex.series.length > 0);

            posthog.capture("workout_completed", {
              workout_id: Number(id),
              workout_nome: workout?.nome || "Treino",
              duracao_segundos: tempoDecorrido,
              total_series: todasAsSeries.length,
              volume_total: Math.round(volume),
              exercicios_count: exerciciosPayload.length,
              xp_ganho: xpEarned,
            });

            router.replace({
              pathname: "/workout/feedback",
              params: {
                session_id: String(sessionResult?.id_sessao || ""),
                nome: workout?.nome || "Treino",
                duracao: String(tempoDecorrido),
                totalSeries: String(todasAsSeries.length),
                volume: String(Math.round(volume)),
                exercicios: JSON.stringify(exerciciosPayload),
                xpEarned: String(xpEarned),
              },
            });
          } catch (error) {
            console.error("Erro ao concluir treino:", error);
            Alert.alert("Erro", "Não foi possível guardar o treino");
          }
        },
      },
    ]);
  }

  const totalSeries = exercicios.reduce((acc: number, ex: any) => acc + ex.series.length, 0);
  const seriesConcluidas = exercicios.reduce(
    (acc: number, ex: any) => acc + ex.series.filter((s: any) => s.concluida).length,
    0
  );
  const progressoPct = totalSeries > 0 ? seriesConcluidas / totalSeries : 0;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progressoPct,
      duration: 400,
      easing: Easing.out(Easing.ease),
      useNativeDriver: false, // width em % não suporta native driver
    }).start();
  }, [progressoPct]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ["0%", "100%"],
  });

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.background, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator size="large" color={theme.accent} />
        <Text style={{ color: theme.textSecondary, marginTop: 16, fontSize: 15 }}>A carregar treino...</Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      {/* ── Header: Timer + Pause ── */}
      <View
        style={{
          paddingTop: safeTop + 12,
          paddingHorizontal: 20,
          paddingBottom: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: theme.backgroundSecondary,
          borderBottomWidth: 1,
          borderBottomColor: theme.backgroundTertiary,
        }}
      >
        <Pressable
          onPress={cancelarTreino}
          accessibilityLabel="Cancelar treino"
          accessibilityRole="button"
          style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
        >
          <Ionicons name="close" size={24} color={theme.text} />
        </Pressable>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View>
            <Ionicons name="time-outline" size={20} color={theme.accent} />
            {!timerPaused && (
              <Animated.View
                style={{
                  position: "absolute",
                  top: -2,
                  right: -2,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.accentGreen || "#34C759",
                  opacity: pulseAnim,
                }}
              />
            )}
          </View>
          <Text style={{ color: theme.text, fontSize: 22, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {formatarTempo(tempoDecorrido)}
          </Text>
        </View>

        <Pressable
          onPress={togglePause}
          accessibilityLabel={timerPaused ? "Retomar treino" : "Pausar treino"}
          accessibilityRole="button"
          style={({ pressed }) => ({
            opacity: pressed ? 0.6 : 1,
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: timerPaused ? theme.accent : theme.backgroundTertiary,
            alignItems: "center",
            justifyContent: "center",
          })}
        >
          <Ionicons name={timerPaused ? "play" : "pause"} size={22} color={timerPaused ? "#fff" : theme.text} />
        </Pressable>
      </View>

      <Animated.ScrollView
        style={{ flex: 1, opacity: contentFade }}
        contentContainerStyle={{ paddingBottom: restTimer === null ? 140 : 310, paddingTop: 16 }}
      >
        {exercicios.map((exercicio: ExercicioAtivo) => {
          const concluidas = exercicio.series.filter((s: any) => s.concluida).length;
          const todasConcluidas = concluidas === exercicio.series.length && exercicio.series.length > 0;
          return (
            <View
              key={exercicio.id}
              style={{
                backgroundColor: todasConcluidas ? (theme.accentGreen || "#34C759") : theme.backgroundTertiary,
                borderRadius: 20,
                marginHorizontal: 16,
                marginBottom: 14,
              }}
            >
              <View
                style={{
                  backgroundColor: theme.backgroundSecondary,
                  borderRadius: 20,
                  borderWidth: 2,
                  borderColor: todasConcluidas ? (theme.accentGreen || "#34C759") : theme.backgroundTertiary,
                  overflow: "hidden",
                  flexDirection: "row",
                  transform: [{ translateY: -4 }],
                  marginBottom: 4,
                }}
              >
              <View style={{ flex: 1, padding: 16 }}>
                {/* ── Exercise Header ── */}
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 14 }}>
                  {todasConcluidas && (
                    <View style={{ marginRight: 8 }}>
                      <Ionicons name="checkmark-circle" size={18} color={theme.accentGreen || "#34C759"} />
                    </View>
                  )}
                  <Text
                    style={{
                      color: todasConcluidas ? theme.accentGreen || "#34C759" : theme.text,
                      fontSize: 16,
                      fontWeight: "700",
                      flex: 1,
                    }}
                    numberOfLines={2}
                  >
                    {exercicio.nome}
                  </Text>
                </View>

                {/* ── Series Table ── */}
                <View style={{ gap: 2 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8, marginBottom: 4 }}>
                    <View style={{ width: 32 }} />
                    <Text style={{ flex: 1, color: theme.textTertiary, fontSize: 10, fontWeight: "700", letterSpacing: 0.8, textAlign: "center" }}>
                      PESO (kg)
                    </Text>
                    <Text style={{ flex: 1, color: theme.textTertiary, fontSize: 10, fontWeight: "700", letterSpacing: 0.8, textAlign: "center" }}>
                      REPS
                    </Text>
                    <View style={{ width: 40 }} />
                  </View>

                  {exercicio.series.map((serie: Serie, sIndex: number) => {
                    const prevPeso = getPlaceholder(exercicio.id, sIndex, "peso");
                    const prevReps = getPlaceholder(exercicio.id, sIndex, "repeticoes");
                    const hasPrevious = prevPeso !== "-" && prevReps !== "-";
                    return (
                      <SerieRow
                        key={sIndex}
                        serie={serie}
                        index={sIndex}
                        exercicioNome={exercicio.nome}
                        prevPeso={prevPeso}
                        prevReps={prevReps}
                        hasPrevious={hasPrevious}
                        theme={theme}
                        onChangeValor={(campo, valor) => atualizarSerie(exercicio.id, sIndex, campo, valor)}
                        onToggleConcluida={() => {
                          autoFillFromPrevious(exercicio.id, sIndex);
                          toggleSerieConcluida(exercicio.id, sIndex);
                        }}
                      />
                    );
                  })}
                </View>

                {/* ── Add Series Button ── */}
                <Button
                  variant="duo"
                  size="sm"
                  onPress={() => adicionarSerie(exercicio.id)}
                  accessibilityLabel={`Adicionar série a ${exercicio.nome}`}
                  style={{ marginTop: 10, alignSelf: "center" }}
                >
                  + Adicionar Série
                </Button>
              </View>
              </View>
            </View>
          );
        })}
      </Animated.ScrollView>


      {/* ── Footer fixo ── */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          paddingHorizontal: 20,
          paddingTop: 12,
          paddingBottom: 24,
          backgroundColor: theme.background,
        }}
      >
        {restTimer !== null && (
          <RestPanel
            segundos={restTimer}
            total={restDefault}
            onAjustar={ajustarRestTimer}
            onSaltar={skipRestTimer}
          />
        )}
        <Button
          variant="duo"
          size="lg"
          onPress={concluirTreino}
          style={{ width: "100%" }}
        >
          Concluir Treino
        </Button>
      </View>
    </View>
  );
}