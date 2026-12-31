import { xpApi } from "../../../src/services/api/xp";

const mockFrom = jest.fn();
jest.mock("../../../src/lib/supabase", () => ({
  supabase: { from: (...args: any[]) => mockFrom(...args) },
}));

function tabela(...respostas: any[]) {
  const q: any = { maybeSingle: jest.fn() };
  ["select", "update", "eq"].forEach((m) => { q[m] = jest.fn().mockReturnValue(q); });
  respostas.forEach((r) => q.maybeSingle.mockResolvedValueOnce(r));
  mockFrom.mockReturnValue(q);
  return q;
}

describe("xpApi.creditar", () => {
  it("grava o XP e o nível novos no perfil", async () => {
    const q = tabela({ data: { xp: 90, nivel: 1 } }, { data: { xp: 15, nivel: 2 } });
    expect(await xpApi.creditar("u1", 25)).toEqual({ xp: 15, nivel: 2 });
    expect(q.update).toHaveBeenCalledWith({ xp: 15, nivel: 2 });
    expect(q.eq).toHaveBeenCalledWith("id", "u1");
  });

  it("devolve null quando não consegue ler ou gravar", async () => {
    const q = tabela({ data: null, error: { message: "sem rede" } });
    expect(await xpApi.creditar("u1", 25)).toBeNull();
    expect(q.update).not.toHaveBeenCalled();
    tabela({ data: { xp: 0, nivel: 1 } }, { data: null, error: { message: "recusado" } });
    expect(await xpApi.creditar("u1", 25)).toBeNull();
  });
});
