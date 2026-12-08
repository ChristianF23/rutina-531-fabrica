import { useEffect, useRef, useState } from 'react'
import { SESSION_BLOCK_KEYS } from '../domain/types'
import {
  BLOCK_LABELS,
  REST_PRESETS_SEC,
  computeTimerSnapshot,
  formatClockSec,
  type SessionTimerState,
} from './session-timer'

export interface SessionTimerBarProps {
  timerState: SessionTimerState
  soundEnabled: boolean
  vibrationEnabled: boolean
  onToggleRun: () => void
  onReset: () => void
  onStartRest: (durationSec: number) => void
  onCancelRest: () => void
}

interface WindowWithWebkitAudio extends Window {
  webkitAudioContext?: typeof AudioContext
}

function playSoftRestTone(): void {
  try {
    if (typeof window === 'undefined') return
    const audioWindow = window as WindowWithWebkitAudio
    const AudioCtx = window.AudioContext ?? audioWindow.webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    const oscillator = ctx.createOscillator()
    const gain = ctx.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(660, ctx.currentTime)

    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.03)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35)

    oscillator.connect(gain)
    gain.connect(ctx.destination)

    oscillator.start(ctx.currentTime)
    oscillator.stop(ctx.currentTime + 0.36)
    oscillator.onended = () => {
      void ctx.close().catch(() => {})
    }
  } catch {
    // Ignore audio failures in unsupported or restricted environments
  }
}

export function SessionTimerBar({
  timerState,
  soundEnabled,
  vibrationEnabled,
  onToggleRun,
  onReset,
  onStartRest,
  onCancelRest,
}: SessionTimerBarProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now())
  const alertedRestEndsAtRef = useRef<number | null>(null)

  const restStartedAtMs =
    timerState.restEndsAtMs !== null
      ? timerState.restEndsAtMs - timerState.restTargetSec * 1000
      : 0
  const effectiveNowMs = Math.max(
    nowMs,
    timerState.startedAtMs ?? 0,
    timerState.blockStartedAtMs ?? 0,
    restStartedAtMs,
  )
  const snapshot = computeTimerSnapshot(timerState, effectiveNowMs)

  const shouldTick = timerState.isRunning || snapshot.isRestActive

  useEffect(() => {
    if (!shouldTick) return

    const intervalId = window.setInterval(() => {
      setNowMs(Date.now())
    }, 500)

    return () => {
      window.clearInterval(intervalId)
    }
  }, [shouldTick])

  useEffect(() => {
    if (
      timerState.restEndsAtMs !== null &&
      snapshot.isRestFinished &&
      snapshot.restRemainingSec === 0 &&
      alertedRestEndsAtRef.current !== timerState.restEndsAtMs
    ) {
      alertedRestEndsAtRef.current = timerState.restEndsAtMs

      if (vibrationEnabled && typeof navigator !== 'undefined') {
        try {
          navigator.vibrate?.([140, 80, 140])
        } catch {
          // Ignore vibration errors in unsupported environments
        }
      }

      if (soundEnabled) {
        playSoftRestTone()
      }
    }
  }, [
    timerState.restEndsAtMs,
    snapshot.isRestFinished,
    snapshot.restRemainingSec,
    soundEnabled,
    vibrationEnabled,
  ])

  const canReset =
    snapshot.totalElapsedSec > 0 ||
    snapshot.isRunning ||
    snapshot.activeBlock !== null ||
    timerState.restEndsAtMs !== null

  return (
    <section className="panel timer-bar" aria-label="Temporizador de sesión">
      <div className="timer-top">
        <div className="timer-clock-group">
          <span className="timer-clock" aria-label="Tiempo transcurrido">
            {formatClockSec(snapshot.totalElapsedSec)}
          </span>
          {snapshot.activeBlock ? (
            <span className="timer-block-chip">
              {BLOCK_LABELS[snapshot.activeBlock]}
            </span>
          ) : null}
        </div>

        <div className="timer-actions">
          <button
            type="button"
            className="primary-btn"
            onClick={onToggleRun}
          >
            {snapshot.isRunning ? 'Pausar' : 'Iniciar'}
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={onReset}
            disabled={!canReset}
          >
            Reiniciar
          </button>
        </div>
      </div>

      <div className="timer-rest-row">
        {snapshot.isRestActive ? (
          <div className="timer-rest-active">
            <span className="timer-rest-countdown" role="timer">
              Descanso {formatClockSec(snapshot.restRemainingSec)}
            </span>
            <button
              type="button"
              className="secondary-btn"
              onClick={onCancelRest}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <>
            {snapshot.isRestFinished ? (
              <span className="timer-rest-done" role="status" aria-live="polite">
                Descanso listo
              </span>
            ) : null}
            <div
              className="timer-rest-presets"
              role="group"
              aria-label="Descanso rápido"
            >
              {REST_PRESETS_SEC.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className="secondary-btn"
                  onClick={() => onStartRest(sec)}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <details className="timer-blocks-details">
        <summary>Desglose por bloque</summary>
        <div className="timer-blocks-grid">
          {SESSION_BLOCK_KEYS.map((blockKey) => (
            <div key={blockKey} className="timer-block-item">
              <span>{BLOCK_LABELS[blockKey]}</span>
              <strong>
                {formatClockSec(snapshot.blockDurationsSec[blockKey] ?? 0)}
              </strong>
            </div>
          ))}
        </div>
      </details>
    </section>
  )
}
