'use client'

import { useEffect, useRef, useState } from 'react'

export function StudioAudio({ source }: { source: string }) {
  const player = useRef<HTMLAudioElement>(null)
  const [levels, setLevels] = useState<number[]>([])
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [loop, setLoop] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    if (typeof AudioContext !== 'function') return
    const context = new AudioContext()
    void fetch(source, { signal: controller.signal }).then(response => {
      if (!response.ok) throw new Error('Audio preview unavailable.')
      return response.arrayBuffer()
    }).then(bytes => context.decodeAudioData(bytes)).then(buffer => {
      if (controller.signal.aborted) return
      const channel = buffer.getChannelData(0)
      const width = Math.max(1, Math.floor(channel.length / 100))
      setLevels(Array.from({ length: 100 }, (_, index) => {
        let peak = 0
        for (let sample = index * width; sample < Math.min((index + 1) * width, channel.length); sample += 24) {
          peak = Math.max(peak, Math.abs(channel[sample]))
        }
        return peak
      }))
    }).catch(() => undefined).finally(() => { if (context.state !== 'closed') void context.close() })
    return () => { controller.abort() }
  }, [source])

  return <div className="studio-audio">
    {levels.length > 0 && <div className="studio-waveform" aria-hidden="true">
      {levels.map((value, index) => <span key={index} data-played={duration > 0 && index / levels.length <= time / duration}
        style={{ height: Math.max(4, value * 100) + '%' }}/>)}
    </div>}
    <audio ref={player} src={source} controls preload="metadata" loop={loop}
      aria-label="Generated ambient soundtrack"
      onLoadedMetadata={event => setDuration(event.currentTarget.duration)}
      onTimeUpdate={event => setTime(event.currentTarget.currentTime)}/>
    <label className="studio-check"><input type="checkbox" checked={loop} onChange={event => setLoop(event.target.checked)}/> Loop playback</label>
  </div>
}
