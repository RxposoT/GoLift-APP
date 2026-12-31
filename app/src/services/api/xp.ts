import { supabase } from "../../lib/supabase";
import { aplicarXp, type NivelXp } from "../../utils/xp";

export const xpApi = {
  /** Soma o XP ao perfil. Devolve o nível e o XP gravados, ou null se falhar. */
  creditar: async (userId: string, ganho: number): Promise<NivelXp | null> => {
    const { data, error } = await supabase.from("profiles").select("xp, nivel").eq("id", userId).maybeSingle();
    if (error || !data) return null;

    const novo = aplicarXp({ xp: data.xp ?? 0, nivel: data.nivel ?? 1 }, ganho);
    const { data: gravado, error: erroAoGravar } = await supabase
      .from("profiles")
      .update(novo)
      .eq("id", userId)
      .select("xp, nivel")
      .maybeSingle();
    return erroAoGravar || !gravado ? null : novo;
  },
};
