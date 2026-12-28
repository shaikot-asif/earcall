import { Notification } from 'electron'

/** Notifications must stay referenced, or their events can be lost to garbage collection. */
const active = new Set<Notification>()

export function notify(title: string, body: string, onClick?: () => void): void {
  if (!Notification.isSupported()) {
    console.warn('[notification] not supported on this system')
    return
  }
  // Silent, because the voice is the sound.
  const notification = new Notification({ title, body, silent: true })
  active.add(notification)
  notification.on('show', () => console.log('[notification] shown'))
  if (onClick) notification.on('click', onClick)
  notification.on('close', () => active.delete(notification))
  notification.on('failed', (_event, error) => {
    console.error('[notification] failed:', error)
    active.delete(notification)
  })
  notification.show()
}
