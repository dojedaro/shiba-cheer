import { expect, mock, test } from 'claude-code/testing'

const todo = (content: string, status: 'completed' | 'pending') => ({ content, status, activeForm: content })

function recordWindows(on: any) {
  const opened: Record<string, string>[] = []
  on('process.run', (_: unknown, e: any) => {
    opened.push(e.init?.env ?? e.env ?? {})
    return { value: { exitCode: 0, stdout: '', stderr: '' } }
  })
  return opened
}

test('a finished todo opens the Shiba window with its name', async ($, on) => {
  const opened = recordWindows(on)
  on('tool.call', () => ({
    result: { oldTodos: [todo('Write mod', 'pending')], newTodos: [todo('Write mod', 'completed')] },
  }))
  await $.tool.call({ tool: 'TodoWrite', todos: [todo('Write mod', 'completed')] })

  expect(opened.length).toBe(1)
  expect(opened[0]?.SHIBA_SUBJECT).toBe('Write mod')
  expect(opened[0]?.SHIBA_IMAGE).toMatch(/assets\/shiba\.png$/)
})

test('a TaskUpdate to completed uses the title from TaskCreate', async ($, on) => {
  const opened = recordWindows(on)
  on('tool.call', { tool: 'TaskCreate' }, () => ({ result: { task: { id: '7', subject: 'Ship it' } } }))
  on('tool.call', { tool: 'TaskUpdate' }, () => ({
    result: { success: true, taskId: '7', updatedFields: ['status'], statusChange: { from: 'in_progress', to: 'completed' } },
  }))
  await $.tool.call({ tool: 'TaskCreate', subject: 'Ship it', description: '' })
  await $.tool.call({ tool: 'TaskUpdate', taskId: '7', status: 'completed' })

  expect(opened.map(env => env.SHIBA_SUBJECT)).toEqual(['Ship it'])
})

test('an unfinished todo opens nothing', async ($, on) => {
  const opened = recordWindows(on)
  on('tool.call', () => ({ result: { oldTodos: [], newTodos: [todo('A', 'pending')] } }))
  await $.tool.call({ tool: 'TodoWrite', todos: [todo('A', 'pending')] })
  expect(opened.length).toBe(0)
})

const turn = (id: string, durationMs: number, extra: Record<string, unknown> = {}) => ({
  turnId: id, durationMs, reason: 'answer', answer: 'ok', isAborted: false, ...extra,
}) as any

test('a reply of 30s or more opens the window with a one-line summary', async ($, on) => {
  mock.clock(on)
  const opened = recordWindows(on)
  on('model.complete', () => ({ value: { isAnswered: true, text: '"Fixed the login bug on settings."', usage: {} } as any }))
  on('turn.start', (_, e) => ({ turnId: (e as any).turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  await $.turn.start({ text: 'Fix the login bug on the settings page please', turnId: 't1' } as any)
  await $.turn.complete(turn('t1', 45_000))

  expect(opened.length).toBe(1)
  expect(opened[0]?.SHIBA_TITLE).toBe('Done!')
  expect(opened[0]?.SHIBA_SUBJECT).toBe('Fixed the login bug on settings')
})

test('if the summary fails, the caption falls back to the prompt', async ($, on) => {
  mock.clock(on)
  const opened = recordWindows(on)
  on('model.complete', () => ({ value: { isAnswered: false, reason: 'api-error' } as any }))
  on('turn.start', (_, e) => ({ turnId: (e as any).turnId }))
  on('turn.complete', () => ({ text: 'ok' }))
  await $.turn.start({ text: 'Write the  README\nfor the repo', turnId: 't2' } as any)
  await $.turn.complete(turn('t2', 40_000))

  expect(opened[0]?.SHIBA_SUBJECT).toBe('Write the README for the repo')
})

test('quick replies, interrupted ones and subagents open nothing', async ($, on) => {
  const opened = recordWindows(on)
  on('turn.complete', () => ({ text: 'ok' }))
  await $.turn.complete(turn('a', 5_000))
  await $.turn.complete(turn('b', 60_000, { reason: 'aborted', isAborted: true }))
  await $.turn.complete(turn('c', 60_000, { agentId: 'sub-1' }))
  expect(opened.length).toBe(0)
})
