import type { SpeechRequest } from '../../shared/voice'
import type { PausedMedia } from './media'

/** Speech must not wait longer than this for the media to pause. */
const PAUSE_TIMEOUT = 1500
/** A short gap before the media returns, which also joins alerts that follow each other closely. */
const RESUME_DELAY = 500
/** Longer than any message takes. The media returns after this even if speech never reports its end. */
const SPEECH_TIMEOUT = 120_000

export interface SpeechQueue {
  speak(request: SpeechRequest, pauseFirst: boolean): void
  /** Call each time a message has been spoken, or has failed. */
  finished(): void
  /** Call when nothing more will be spoken, such as when the voice window has crashed. */
  reset(): void
}

/** Keeps media paused from before the first message until after the last one waiting. */
export function createSpeechQueue(
  say: (request: SpeechRequest) => void,
  pauseMedia: () => PausedMedia
): SpeechQueue {
  let waiting = 0
  let media: PausedMedia | undefined
  let resumed: Promise<void> = Promise.resolve()
  let previous: Promise<void> = Promise.resolve()
  let timer: NodeJS.Timeout | undefined

  const reset = (): void => {
    clearTimeout(timer)
    waiting = 0
    if (media) resumed = media.resume()
    media = undefined
  }
  const resetAfter = (delay: number): void => {
    clearTimeout(timer)
    timer = setTimeout(reset, delay)
  }
  const pause = async (): Promise<void> => {
    // Media that is still being resumed would look paused, and then play over the message.
    await atMost(PAUSE_TIMEOUT, resumed)
    media = pauseMedia()
    await atMost(PAUSE_TIMEOUT, media.ready)
  }

  return {
    speak: (request, pauseFirst) => {
      waiting++
      resetAfter(SPEECH_TIMEOUT)
      previous = previous.then(async () => {
        try {
          if (pauseFirst && !media) await pause()
        } catch (error) {
          console.error('[media] could not pause:', error)
        }
        say(request)
      })
    },
    finished: () => {
      waiting = Math.max(0, waiting - 1)
      resetAfter(waiting === 0 ? RESUME_DELAY : SPEECH_TIMEOUT)
    },
    reset
  }
}

function atMost(ms: number, promise: Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
