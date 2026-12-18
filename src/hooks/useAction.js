import { useState } from 'react'

/** Runs an async action with a busy flag and a readable error: [run, { busy, error }]. */
export function useAction(action, messageOf) {
  const [state, setState] = useState({ busy: false, error: null })
  async function run(...args) {
    setState({ busy: true, error: null })
    try {
      await action(...args)
      setState({ busy: false, error: null })
    } catch (error) {
      setState({ busy: false, error: messageOf(error) })
    }
  }
  return [run, state]
}
