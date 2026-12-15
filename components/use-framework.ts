'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { parseAnswers, type Answers } from '@/lib/examination'

type Access = { mode: 'loading' | 'device' | 'signed-out' }
  | { mode: 'failed'; error: string }
  | { mode: 'account'; revision: number; paid?: boolean }

const deviceKey = 'visions.examination.v1'

export function useFramework() {
  const [access, setAccess] = useState<Access>({ mode: 'loading' })
  const [saved, setSaved] = useState<Answers>({})
  const [answers, setAnswers] = useState<Answers>({})
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null)
  const [reload, setReload] = useState(0)
  const session = useRef(0)
  const pending = useRef<AbortController | undefined>(undefined)
  const deviceSnapshot = useRef<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const current = ++session.current

    async function open() {
      try {
        const response = await fetch('/api/framework', { signal: controller.signal, cache: 'no-store' })
        const result = await response.json()
        if (controller.signal.aborted || current !== session.current) return
        if (!response.ok) throw new Error(result.error ?? 'Could not open your framework.')
        let data = {}
        if (result.mode === 'device') {
          deviceSnapshot.current = window.localStorage.getItem(deviceKey)
          const stored = parseAnswers(JSON.parse(deviceSnapshot.current ?? '{}'))
          if (!stored) throw new Error('The answers on this device could not be read.')
          data = stored
        }
        if (result.mode === 'account') {
          const stored = parseAnswers(result.answers)
          if (!stored || !Number.isSafeInteger(result.revision)) throw new Error('The saved answers could not be read.')
          data = stored
        }
        setAnswers(data)
        setSaved(data)
        setAccess(result)
      } catch (error) {
        if (controller.signal.aborted || current !== session.current) return
        setAccess({ mode: 'failed', error: error instanceof Error ? error.message : 'Could not open your framework.' })
      }
    }

    function accountChanged() {
      session.current++
      pending.current?.abort()
      pending.current = undefined
      setBusy(false)
      setStatus(null)
      setAnswers({})
      setSaved({})
      setAccess({ mode: 'loading' })
      setReload(value => value + 1)
    }

    void open()
    window.addEventListener('visions-account', accountChanged)
    return () => {
      controller.abort()
      pending.current?.abort()
      window.removeEventListener('visions-account', accountChanged)
    }
  }, [reload])

  const editable = access.mode === 'device' || access.mode === 'account'
  const dirty = Object.keys(answers).length !== Object.keys(saved).length
    || Object.entries(answers).some(([id, answer]) => answer !== saved[id])

  function edit(id: string, value: string) {
    setAnswers(current => {
      const next = { ...current }
      if (value) next[id] = value
      else delete next[id]
      return next
    })
    setStatus(null)
  }

  const save = useCallback(async () => {
    if (!editable || !dirty || pending.current) return
    const next = parseAnswers(answers)
    if (!next) {
      setStatus({ text: 'Check the length and spelling of your answers.', error: true })
      return
    }
    const controller = new AbortController()
    const current = session.current
    pending.current = controller
    setBusy(true)
    setStatus(null)
    try {
      if (access.mode === 'device') {
        if (window.localStorage.getItem(deviceKey) !== deviceSnapshot.current) {
          throw new Error('This framework changed in another window. Reload it before saving.')
        }
        const snapshot = JSON.stringify(next)
        window.localStorage.setItem(deviceKey, snapshot)
        deviceSnapshot.current = snapshot
      }
      if (access.mode === 'account') {
        const response = await fetch('/api/framework', {
          method: 'POST', signal: controller.signal, headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ answers: next, revision: access.revision }),
        })
        const data = await response.json()
        if (controller.signal.aborted || current !== session.current) return
        if (!response.ok) throw new Error(data.error ?? 'Could not save your answers.')
        setAccess({ mode: 'account', paid: access.paid, revision: data.revision })
      }
      setAnswers(value => value === answers ? next : value)
      setSaved(next)
      setStatus({ text: 'Answers saved.' })
    } catch (error) {
      if (!controller.signal.aborted && current === session.current) {
        setStatus({ text: error instanceof Error ? error.message : 'Could not save your answers.', error: true })
      }
    } finally {
      if (pending.current === controller) {
        pending.current = undefined
        setBusy(false)
      }
    }
  }, [access, answers, dirty, editable])

  useEffect(() => {
    if (!dirty || busy || status?.error || !editable) return
    const timer = window.setTimeout(() => void save(), 1500)
    function warn(event: BeforeUnloadEvent) { event.preventDefault(); event.returnValue = true }
    window.addEventListener('beforeunload', warn)
    return () => { window.clearTimeout(timer); window.removeEventListener('beforeunload', warn) }
  }, [dirty, busy, editable, status, save])

  return {
    paid: access.mode === 'account' && access.paid === true,
    mode: access.mode, error: access.mode === 'failed' ? access.error : '', answers, saved,
    busy, dirty, editable, status, edit, save, retry: () => setReload(value => value + 1),
  }
}

export type FrameworkStore = ReturnType<typeof useFramework>
