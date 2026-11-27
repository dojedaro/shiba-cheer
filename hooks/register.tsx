import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

// TaskUpdate only carries an id, so remember each task's title from TaskCreate.
const subjects = atom({ plugin: 'shiba-cheer', key: 'subjects' } as const, {} as Record<string, string>)

// A reply has to take at least this long to earn a Shiba, so quick answers stay quiet.
const MIN_REPLY_MS = 30_000
const SUMMARY_TIMEOUT_MS = 6_000

const LINES = [
  'much complete. wow.',
  'such task. very done.',
  'so productive. amaze.',
  'wow. many progress.',
  'very finish. much proud.',
]

// Opens the cartoon Shiba in its own small window at the bottom-right of the screen.
// The outer PowerShell starts the window detached and exits at once, so Claude is not held up.
async function celebrate($: EngineInterface, subject: string, title = 'Task done!') {
  const line = LINES[Math.floor(Math.random() * LINES.length)] ?? LINES[0]!
  const assets = `${$.plugin.root}/assets`
  await $.process.run(
    [
      'powershell',
      '-NoProfile',
      '-NonInteractive',
      '-WindowStyle',
      'Hidden',
      '-Command',
      "Start-Process powershell -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-STA','-File',('\"' + $env:SHIBA_SCRIPT + '\"')",
    ],
    {
      env: {
        SHIBA_SCRIPT: `${assets}/shiba-popup.ps1`,
        SHIBA_IMAGE: `${assets}/shiba.png`,
        SHIBA_SUBJECT: subject.slice(0, 80),
        SHIBA_LINE: line,
        SHIBA_TITLE: title,
      },
      timeoutMs: 15000,
    },
  )
}

// The start of a prompt, squeezed onto one line: the fallback caption.
function firstWords(text: string): string {
  const words = text.replace(/\s+/g, ' ').trim()
  return words === '' ? 'Your request' : words.length > 60 ? `${words.slice(0, 59)}…` : words
}

// Asks a small, fast model for a one-line summary of what the session just did,
// so the window says which session finished. Falls back to the prompt's start.
async function summarize($: EngineInterface, prompt: string, answer: string): Promise<string> {
  const stop = new AbortController()
  const timer = $.clock.after(SUMMARY_TIMEOUT_MS, () => stop.abort())
  try {
    const r = await $.model.complete(
      {
        model: 'haiku',
        effort: 'low',
        maxTokens: 40,
        system:
          'You label finished coding-assistant tasks for a desktop notification. ' +
          'Reply with ONE line of at most 9 words saying what was done, in past tense, ' +
          'like "Fixed the login bug on the settings page". No quotes, no period, nothing else.',
        prompt: `The user asked:
${prompt.slice(0, 2000)}

The assistant finished with:
${answer.slice(-2000)}`,
      },
      { signal: stop.signal },
    )
    const line = r.isAnswered ? r.text.replace(/\s+/g, ' ').trim().replace(/^["'\s]+|["'.\s]+$/g, '') : ''
    return line === '' ? firstWords(prompt) : line.slice(0, 80)
  } catch {
    return firstWords(prompt)
  } finally {
    timer.cancel()
  }
}

export const register: Register = on => {
  // The prompt each main-loop turn started from, to caption the window.
  const prompts = new Map<string, string>()

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      prompts.set(e.turnId, e.text)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (e.agentId === undefined) {
      const text = prompts.get(e.turnId) ?? ''
      prompts.delete(e.turnId)
      if (e.reason === 'answer' && e.durationMs >= MIN_REPLY_MS) {
        const caption = await summarize($, text, e.answer)
        await celebrate($, caption, 'Done!')
      }
    }
    return done
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'shiba',
      description: 'Preview the Shiba Inu that cheers finished tasks',
    })
    return next(e)
  })

  on('command.run', { command: 'shiba' }, async ($, e) => {
    await celebrate($, e.args?.trim() || 'Preview the Shiba')
    return { text: 'Shiba incoming 🐕' }
  })

  on('tool.call', { tool: 'TodoWrite' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError !== true) {
      const before = new Set(
        ran.result.oldTodos.filter(t => t.status === 'completed').map(t => t.content),
      )
      const fresh = ran.result.newTodos.filter(
        t => t.status === 'completed' && !before.has(t.content),
      )
      const last = fresh[fresh.length - 1]
      if (last !== undefined) {
        await celebrate($, last.content)
      }
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'TaskCreate' }, async ($, e, next) => {
    const ran = await next(e)
    if (ran.deny === undefined && ran.isError !== true) {
      const task = ran.result.task
      await update($, subjects, map => ({ ...map, [task.id]: task.subject }))
    }
    return ran
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: 'TaskUpdate' }, async ($, e, next) => {
    const ran = await next(e)
    if (
      ran.deny === undefined &&
      ran.isError !== true &&
      ran.result.statusChange?.to === 'completed'
    ) {
      const map = await read($, subjects)
      await celebrate($, e.subject ?? map[e.taskId] ?? `Task #${e.taskId}`)
    }
    return ran
  }).catch(($, e, next) => next(e))
}
