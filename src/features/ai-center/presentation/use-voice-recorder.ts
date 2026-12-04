import { useEffect, useRef, useState } from 'react'

export type RecorderState = 'idle' | 'recording' | 'unsupported' | 'denied'

const supported = () =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder !== 'undefined' &&
  !!navigator.mediaDevices?.getUserMedia

/** Grava o microfone com MediaRecorder. `stop` devolve o áudio gravado (ou null se nada foi gravado). */
export function useVoiceRecorder() {
  const [state, setState] = useState<RecorderState>(() => (supported() ? 'idle' : 'unsupported'))
  const recorder = useRef<MediaRecorder | null>(null)
  const chunks = useRef<Blob[]>([])

  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((track) => track.stop())
    },
    [],
  )

  async function start() {
    if (!supported()) return setState('unsupported')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const media = new MediaRecorder(stream)
      chunks.current = []
      media.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.current.push(event.data)
      }
      media.start()
      recorder.current = media
      setState('recording')
    } catch {
      setState('denied')
    }
  }

  function stop(): Promise<Blob | null> {
    const media = recorder.current
    if (!media) return Promise.resolve(null)
    return new Promise((resolve) => {
      media.onstop = () => {
        media.stream.getTracks().forEach((track) => track.stop())
        recorder.current = null
        setState('idle')
        const audio = new Blob(chunks.current, { type: media.mimeType || 'audio/webm' })
        resolve(audio.size > 0 ? audio : null)
      }
      media.stop()
    })
  }

  return { state, start, stop }
}
