import { spawn } from 'node:child_process'
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { SubagentProvider, SubagentRun, SubagentStartRequest } from '@deepseek-ai/dsh-subagent'
import LocalSubprocessRuntime from '@deepseek-ai/dsh-subprocess-local'
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apply, Config, name } from '../src/index.ts'

const override = 'DSH_FISHPOND_SUBAGENT_CODEX_BIN'
const ctx = new Context()
const runtime = new LocalSubprocessRuntime(ctx)
let cwd: string
let bin: string
let controller: AbortController
let run: SubagentRun | undefined
const warn = vi.fn()
const launch = vi.fn(runtime.spawn.bind(runtime))

afterAll(() => ctx.fiber.dispose())

beforeEach(() => {
  cwd = mkdtempSync(join(process.cwd(), 'node_modules', 'fake-codex-'))
  bin = join(cwd, 'codex')
  const script = join(cwd, 'server.cjs')
  const source = readFileSync(new URL('./fake-app-server.cjs', import.meta.url), 'utf8')
  writeFileSync(script, `#!${process.execPath}\n${source}`, { mode: 0o700 })
  symlinkSync(script, bin)
  // Use the local runtime's POSIX test backend without probing user systemd.
  runtime.internals = {
    platform: 'darwin',
    spawn(program, args, options) {
      if (program !== bin && program !== script) throw new Error('Only the fixture may run')
      return spawn(program, args, options)
    },
  }
  vi.stubEnv('PATH', cwd)
  vi.stubEnv(override, undefined)
  vi.stubEnv('DSH_TEST_ONLY', 'probe')
  vi.stubEnv('HOME', cwd)
  vi.stubEnv('CODEX_HOME', join(cwd, 'native'))
  controller = new AbortController()
})

afterEach(async () => {
  await run?.dispose()
  run = undefined
  vi.unstubAllEnvs()
  vi.clearAllMocks()
  rmSync(cwd, { recursive: true, force: true })
})

async function start(scenario = 'success', config: Config = {}) {
  let provider!: SubagentProvider
  apply({
    subagents: { registerProvider: (value: SubagentProvider) => { provider = value } },
    subprocess: { resolveExecutable: runtime.resolveExecutable.bind(runtime), spawn: launch },
    logger: { warn },
  } as unknown as Context, Config({
    ...config,
    env: { SCENARIO: scenario, ...config.env },
  }))
  expect(provider.name).toBe('fishpond-codex')
  run = await provider.start!({
    cwd,
    signal: controller.signal,
    parent: {} as SubagentStartRequest['parent'],
    prompt: [{ type: 'text', text: 'test task' }],
  })
  return run
}

function trace() {
  return readFileSync(join(cwd, 'trace.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line))
}

it('uses PATH, native settings and a single ephemeral thread without a model override', async () => {
  expect(name).toBe('dsh-fishpond-subagent-codex')
  expect(await (await start()).result).toEqual({
    output: [{ type: 'text', text: 'final text' }],
    stopReason: 'completed',
  })
  expect(launch).toHaveBeenCalledTimes(1)
  const [child, ...frames] = trace()
  expect(child).toEqual({
    argv: [bin, 'app-server', '--stdio'], home: cwd, codexHome: join(cwd, 'native'), leaked: false,
  })
  expect(frames.map(frame => frame.method)).toEqual(['initialize', 'initialized', 'thread/start', 'turn/start'])
  expect(frames[2].params).toEqual({ cwd, ephemeral: true, approvalPolicy: 'never' })
  expect(frames[3].params).toEqual({
    threadId: 'thread', input: [{ type: 'text', text: 'test task', text_elements: [] }],
  })
})

it('prefers the host override and passes explicit model and permission settings', async () => {
  const script = join(cwd, 'server.cjs')
  vi.stubEnv(override, script)
  const child = await start('success', { model: 'test-model', permissionMode: 'approve-for-me' })
  expect((await child.result).stopReason).toBe('completed')
  expect(trace()[0].argv).toEqual([script, 'app-server', '--stdio'])
  expect(trace()[3].params).toEqual({
    cwd, ephemeral: true, model: 'test-model', approvalPolicy: 'on-request',
    approvalsReviewer: 'auto_review', sandbox: 'workspace-write',
  })
})

it('consumes a profile override without forwarding it to the child', async () => {
  vi.stubEnv(override, join(cwd, 'absent'))
  const child = await start('success', { env: { [override]: bin } })
  expect((await child.result).stopReason).toBe('completed')
  expect(trace()[0].leaked).toBe(false)
})

it('does not spawn if cancellation races executable lookup', async () => {
  const pending = start()
  controller.abort()
  await expect(pending).rejects.toThrow(/aborted before app-server startup/)
  expect(launch).not.toHaveBeenCalled()
})

it.each(['missing', 'invalid override', 'non-executable', 'directory'])('rejects %s before spawn', async kind => {
  if (kind === 'invalid override') vi.stubEnv(override, join(cwd, 'absent'))
  if (kind === 'non-executable') chmodSync(bin, 0o600)
  if (kind === 'directory') vi.stubEnv(override, cwd)
  const env = { PATH: kind === 'missing' ? join(cwd, 'absent') : cwd }
  await expect(start('success', { env })).rejects.toThrow(/stage: initialize/)
  expect(launch).not.toHaveBeenCalled()
})

it.each([
  ['badRequest', 'product-error', 'error'],
  ['unauthorized', 'access-policy', 'error'],
  ['contextWindowExceeded', 'limit', 'max-tokens'],
  ['serverOverloaded', 'service', 'error'],
  [{ httpConnectionFailed: { httpStatusCode: 503 } }, 'transport; HTTP status: 503', 'error'],
] as const)('classifies %j without exposing server details', async (info, category, stopReason) => {
  const result = await (await start(JSON.stringify(info))).result
  expect(result.stopReason).toBe(stopReason)
  expect(result.diagnostic).toContain(`category: ${category}`)
  expect(JSON.stringify([result, warn.mock.calls])).not.toContain('private detail')
})

it.each(['persistent', 'exit'])('rejects startup on %s and reaps the process', async scenario => {
  await expect(start(scenario)).rejects.toThrow(/stage: (initialize|thread-start)/)
  expect(await launch.mock.results[0].value.waitForExit()).toBe(true)
})

it.each([
  ['empty', 'invalid-result'],
  ['early', 'process'],
  ['unknown', 'unknown'],
])('fails closed on %s after startup', async (scenario, category) => {
  const result = await (await start(scenario)).result
  expect(result.stopReason).toBe('error')
  expect(result.diagnostic).toContain(`category: ${category}`)
})

it('grants no extra permissions', async () => {
  expect((await (await start('approval')).result).stopReason).toBe('completed')
  expect(trace().at(-1).result).toEqual({ permissions: {}, scope: 'turn' })
})

it('cancels an unresponsive turn and disposes the child idempotently', async () => {
  const child = await start('hang')
  controller.abort()
  expect((await child.result).stopReason).toBe('aborted')
  await Promise.all([child.dispose(), child.dispose()])
  expect(await launch.mock.results[0].value.waitForExit()).toBe(true)
})
