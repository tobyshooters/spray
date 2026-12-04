import { createClient } from "@supabase/supabase-js"

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// supabase-js's default navigatorLock throws when it can't take the auth lock
// right away (acquireTimeout 0 — another tab is already refreshing the token).
// _startAutoRefresh calls the tick from a bare setTimeout with no .catch(), so
// that throw surfaces as an uncaught promise rejection. Still unfixed upstream
// as of 2.120.0. Skipping the turn is the intended behaviour, so do that quietly.
async function authLock(name, acquireTimeout, fn) {
  const locks = globalThis.navigator?.locks
  if (typeof locks?.request !== "function") return await fn()

  if (acquireTimeout === 0) {
    return await locks.request(name, { mode: "exclusive", ifAvailable: true }, async (lock) =>
      lock ? await fn() : undefined,
    )
  }

  const options = { mode: "exclusive" }
  let timer
  if (acquireTimeout > 0) {
    const abort = new AbortController()
    options.signal = abort.signal
    timer = setTimeout(() => abort.abort(), acquireTimeout)
  }
  try {
    return await locks.request(name, options, async () => await fn())
  } finally {
    clearTimeout(timer)
  }
}

export const supabase = createClient(url, key, { auth: { lock: authLock } })
