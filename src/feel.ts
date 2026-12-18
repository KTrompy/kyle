// Haptics: Android/Chrome get navigator.vibrate. iPhone Safari has no vibrate API, but toggling a
// native <input type="checkbox" switch> (iOS 18+) gives a light system tap, so we click a hidden one.
let sw: HTMLLabelElement | null = null
let enabled = true
// while a finger is holding an event on iPhone, don't click the hidden switch: it can cancel the touch
let holding = false
export const holdTouch = (on: boolean) => { holding = on }
export const setHaptics = (on: boolean) => { enabled = on }
export function haptic(kind: 'light' | 'medium' | 'success' = 'light') {
  if (!enabled) return
  try {
    if ('vibrate' in navigator && typeof navigator.vibrate === 'function' && !/iPhone|iPad/.test(navigator.userAgent)) {
      navigator.vibrate(kind === 'success' ? [10, 40, 14] : kind === 'medium' ? 18 : 10); return
    }
    if (holding) return
    if (!sw) {
      sw = document.createElement('label')
      sw.setAttribute('aria-hidden', 'true')
      sw.style.cssText = 'position:fixed;left:-100px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none'
      const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1
      sw.appendChild(i); document.body.appendChild(sw)
    }
    sw.click()
    if (kind === 'success') setTimeout(() => sw?.click(), 90)
  } catch { }
}

// Light/dark: "night" is the dark look, "day" its light twin. Auto follows the phone's setting.
export const prefersDark = () => matchMedia('(prefers-color-scheme: dark)').matches
export const isDarkLook = (look: string) => look === 'night' || look === 'midnight'
