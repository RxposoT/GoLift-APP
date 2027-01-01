// Hook Stop do Claude Code: não deixa terminar com a verificação a falhar, até 3 tentativas.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CannotVerify, readChanges, selectAreas, verify } from './verify.mjs';

const MAX_ATTEMPTS = 3;
const MAX_OUTPUT = 6000;
const FAILURE = /^\s*(not ok|✖|✕|●|FAIL\b)|\berror\b/i;

// A saída pode ser longa: começa na primeira falha, para o agente ver a causa e não só o fim.
function excerpt({ label, output }, limit) {
  const lines = output.trim().split('\n');
  const first = lines.findIndex(line => FAILURE.test(line));
  return `--- ${label} ---\n${lines.slice(Math.max(first, 0)).join('\n').slice(0, limit)}`;
}

function readState(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; }
}

// Devolve o JSON a entregar ao Claude Code, ou null para deixar terminar sem mensagem.
export async function decide({ input, root, stateFile, run = verify }) {
  const { files, fingerprint } = readChanges(root);
  const { areas, database } = selectAreas(files);
  if (!areas.length && !database) return null;
  const state = readState(stateFile);
  // O mesmo código já passou, ou já esgotou as tentativas: não há nada de novo a verificar.
  if (state.settled === fingerprint) return null;
  const previous = input.stop_hook_active && state.session === input.session_id ? state.failures ?? 0 : 0;
  const save = next => {
    mkdirSync(path.dirname(stateFile), { recursive: true });
    writeFileSync(stateFile, JSON.stringify(next));
  };

  const outcome = await run(root);
  if (outcome.ok) { save({ settled: fingerprint }); return null; }
  const failures = previous + 1;
  const failed = outcome.results.filter(result => !result.ok);
  if (failures >= MAX_ATTEMPTS) {
    save({ settled: fingerprint });
    return { systemMessage: `A verificação falhou ${MAX_ATTEMPTS} vezes (${failed.map(result => result.label).join(', ')}). O agente parou. O PR deve ficar em rascunho.` };
  }
  save({ session: input.session_id, failures });
  const last = failures === MAX_ATTEMPTS - 1
    ? ' Esta é a última tentativa: se não conseguires corrigir, deixa o PR em rascunho e explica ao utilizador o que falha.' : '';
  return {
    decision: 'block',
    reason: `Verificação falhou (${failures} de ${MAX_ATTEMPTS}). Corrige a causa, sem desativar testes.${last}\n${failed.map(result => excerpt(result, MAX_OUTPUT / failed.length)).join('\n')}`,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8' }).trim();
  try {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    const cwd = input.cwd && existsSync(input.cwd) ? input.cwd : process.cwd();
    const root = git(cwd, 'rev-parse', '--show-toplevel');
    const stateFile = path.resolve(root, git(root, 'rev-parse', '--git-path', 'golift-verify.json'));
    const output = await decide({ input, root, stateFile });
    if (output) console.log(JSON.stringify(output));
  } catch (error) {
    // Um problema do ambiente nunca prende o agente. Fica o aviso, e a CI continua a decidir.
    const prefix = error instanceof CannotVerify ? 'Verificação não executada' : 'O hook de verificação falhou';
    console.log(JSON.stringify({ systemMessage: `${prefix}: ${error.message}` }));
  }
}
