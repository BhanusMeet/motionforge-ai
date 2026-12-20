/**
 * Decides which messages are worth saying out loud. Pure: the caller supplies time and `speak`.
 *
 * settleMs   a message must stay current this long first, so brief flickers are never spoken
 * cooldownMs minimum gap between any two spoken messages
 * repeatMs   minimum gap before the same message is spoken again
 * queue      like `speak`, but waits its turn instead of interrupting
 */
export function createFeedbackEngine({ speak, queue = speak, settleMs = 900, cooldownMs = 4000, repeatMs = 12000 }) {
  let current = null
  let currentSince = 0
  let lastSpokenAt = -Infinity
  const spokenAt = new Map()

  return {
    /** Call with the current message (or null) on every update. Returns true if it was spoken. */
    update(message, now) {
      if (message !== current) {
        current = message
        currentSince = now
      }
      if (!message || now - currentSince < settleMs) return false
      if (now - lastSpokenAt < cooldownMs) return false
      if (now - (spokenAt.get(message) ?? -Infinity) < repeatMs) return false
      lastSpokenAt = now
      spokenAt.set(message, now)
      speak(message)
      return true
    },
    /**
     * Says something that always matters, such as the rep number, plus advice if that isn't repetitive.
     * `short` replaces `always` when the advice is left out.
     */
    announce(always, advice, now, short = always) {
      const fresh = advice && now - (spokenAt.get(advice) ?? -Infinity) >= repeatMs
      if (fresh) {
        lastSpokenAt = now
        spokenAt.set(advice, now)
      }
      const text = [fresh ? always : short, fresh && advice].filter(Boolean).join('. ')
      if (text) queue(text)
    },
  }
}
