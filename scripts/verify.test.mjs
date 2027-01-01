import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { CannotVerify, readChanges, report, selectAreas, verify } from './verify.mjs';
import { decide } from './stop-hook.mjs';

function repository(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'golift-verify-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@t',
    '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: 'pipe' });
  const write = (file, text) => {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), text);
  };
  git('init', '-q');
  write('app/a.ts', '1');
  git('add', '-A');
  git('commit', '-qm', 'base');
  git('update-ref', 'refs/remotes/origin/develop', 'HEAD');
  return { root, git, write, stateFile: path.join(root, '.git', 'golift-verify.json') };
}

const failed = { ok: false, results: [{ label: 'Testes da app', ok: false, output: `${'ok\n'.repeat(9000)}not ok 1 - erro X\n${'fim\n'.repeat(9000)}`, seconds: 1 }] };
const passed = { ok: true, results: [{ label: 'Testes da app', ok: true, output: '', seconds: 1 }] };

test('escolhe as áreas como a CI e ignora documentos', () => {
  assert.deepEqual(selectAreas(['README.md', 'scripts/notas.md']), { areas: [], database: false });
  assert.deepEqual(selectAreas(['app/a.ts']).areas, ['app']);
  assert.deepEqual(selectAreas(['scripts/governance.mjs']).areas, ['scripts']);
  assert.deepEqual(selectAreas(['scripts/verify.mjs']).areas, ['app', 'backend', 'scripts']);
  assert.equal(selectAreas(['database/x.sql']).database, true);
});

test('a impressão digital muda com o conteúdo e não com o commit', t => {
  const { root, git, write } = repository(t);
  write('app/novo.ts', 'a');
  const before = readChanges(root);
  assert.deepEqual(before.files, ['app/novo.ts']);
  git('add', '-A');
  git('commit', '-qm', 'novo');
  assert.equal(readChanges(root).fingerprint, before.fingerprint);
  write('app/novo.ts', 'b');
  assert.notEqual(readChanges(root).fingerprint, before.fingerprint);
});

test('sem origin/develop ou com área desconhecida explica que não pode verificar', async t => {
  const { root, git } = repository(t);
  git('update-ref', '-d', 'refs/remotes/origin/develop');
  assert.throws(() => readChanges(root), CannotVerify);
  await assert.rejects(verify(root, { area: 'x' }), CannotVerify);
});

test('o relatório mostra só a saída do que falhou', () => {
  const text = report({ ok: false, results: [...failed.results, { label: 'Lint', ok: true, output: 'ruído', seconds: 2 }] });
  assert.match(text, /erro X/);
  assert.doesNotMatch(text, /ruído/);
  assert.match(report({ ok: true, results: [], database: true }), /por testar aqui/);
});

test('bloqueia duas vezes, liberta à terceira com aviso e não repete o mesmo código', async t => {
  const { root, write, stateFile } = repository(t);
  let runs = 0;
  const run = async () => { runs += 1; return failed; };
  const stop = active => decide({ input: { session_id: 's', stop_hook_active: active }, root, stateFile, run });
  write('app/a.ts', 'partido');
  const first = await stop(false);
  assert.equal(first.decision, 'block');
  assert.match(first.reason, /1 de 3[\s\S]*erro X/);
  assert.match((await stop(true)).reason, /2 de 3.*última tentativa/);
  const third = await stop(true);
  assert.equal(third.decision, undefined);
  assert.match(third.systemMessage, /falhou 3 vezes/);
  assert.equal(await stop(false), null);
  assert.equal(runs, 3);
});

test('uma mensagem nova ou uma verificação aprovada recomeça a contagem', async t => {
  const { root, write, stateFile } = repository(t);
  let outcome = failed;
  const stop = active => decide({ input: { session_id: 's', stop_hook_active: active }, root, stateFile, run: async () => outcome });
  write('app/a.ts', '2');
  await stop(false);
  await stop(true);
  assert.match((await stop(false)).reason, /1 de 3/);
  outcome = passed;
  assert.equal(await stop(true), null);
  outcome = failed;
  write('app/a.ts', '3');
  assert.match((await stop(true)).reason, /1 de 3/);
});

test('conversa sem alterações ou só com documentos termina sem verificar', async t => {
  const { root, write, stateFile } = repository(t);
  const stop = () => decide({ input: { session_id: 's' }, root, stateFile, run: () => assert.fail('não devia correr') });
  assert.equal(await stop(), null);
  write('README.md', 'texto');
  assert.equal(await stop(), null);
});
