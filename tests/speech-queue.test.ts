import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createSpeechQueue, type SpeechQueue } from '../src/main/alerts/speech-queue'

const request = (text: string) => ({ text, voiceUri: '', rate: 1 })
const say = vi.fn()
const resume = vi.fn()
const pauseMedia = vi.fn()
let queue: SpeechQueue
const wait = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

beforeEach(() => {
  vi.useFakeTimers()
  vi.resetAllMocks()
  resume.mockResolvedValue(undefined)
  pauseMedia.mockReturnValue({ ready: Promise.resolve(), resume })
  queue = createSpeechQueue(say, pauseMedia)
})
afterEach(() => void vi.useRealTimers())

test('pauses before speaking and resumes after', async () => {
  let ready = () => {}
  pauseMedia.mockReturnValue({ ready: new Promise<void>((resolve) => (ready = resolve)), resume })
  queue.speak(request('one'), true)
  await wait(100)
  expect(pauseMedia).toHaveBeenCalledOnce()
  expect(say).not.toHaveBeenCalled()
  ready()
  await wait()
  expect(say).toHaveBeenCalledOnce()
  expect(resume).not.toHaveBeenCalled()
  queue.finished()
  await wait(500)
  expect(resume).toHaveBeenCalledOnce()
})

test('stays paused until the last message, spoken in order', async () => {
  queue.speak(request('one'), true)
  queue.speak(request('two'), true)
  await wait()
  expect(say.mock.calls.map(([{ text }]) => text)).toEqual(['one', 'two'])
  queue.finished()
  await wait(5000)
  expect(resume).not.toHaveBeenCalled()
  queue.finished()
  await wait(500)
  expect(pauseMedia).toHaveBeenCalledOnce()
  expect(resume).toHaveBeenCalledOnce()
})

test('leaves media alone when the setting is off', async () => {
  queue.speak(request('one'), false)
  await wait()
  expect(say).toHaveBeenCalledOnce()
  expect(pauseMedia).not.toHaveBeenCalled()
})

test('speaks anyway when pausing hangs or fails', async () => {
  pauseMedia.mockReturnValueOnce({ ready: new Promise(() => {}), resume })
  queue.speak(request('one'), true)
  await wait(1500)
  expect(say).toHaveBeenCalledOnce()
  queue.reset()

  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  pauseMedia.mockImplementationOnce(() => {
    throw new Error('no helper')
  })
  queue.speak(request('two'), true)
  await wait()
  expect(say).toHaveBeenCalledTimes(2)
  log.mockRestore()
})

test('waits for media to finish resuming before pausing it again', async () => {
  let resumed = () => {}
  resume.mockReturnValueOnce(new Promise<void>((resolve) => (resumed = resolve)))
  queue.speak(request('one'), true)
  await wait()
  queue.finished()
  await wait(500)
  queue.speak(request('two'), true)
  await wait(100)
  expect(pauseMedia).toHaveBeenCalledOnce()
  resumed()
  await wait()
  expect(pauseMedia).toHaveBeenCalledTimes(2)
  expect(say).toHaveBeenCalledTimes(2)
})

test('resumes when speech never reports its end', async () => {
  queue.speak(request('one'), true)
  await wait(120_000)
  expect(resume).toHaveBeenCalledOnce()
})
