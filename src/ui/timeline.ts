/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { TimelineStepMeta } from '../types/weather.ts';

export interface TimelineCallbacks {
  onFrameChange: (frameIndex: number, stepMeta: TimelineStepMeta) => void;
  onPlaybackStateChange?: (playing: boolean) => void;
}

const MAX_STEP = 12; // 13 pasos: 0 (Ahora) .. 12 (+12h)
const PLAY_INTERVAL_MS = 1150;

export class RadarTimelineController {
  private callbacks: TimelineCallbacks;
  private steps: TimelineStepMeta[] = [];
  private activeIndex = 0;
  private playing = false;
  private timerId: ReturnType<typeof setInterval> | null = null;

  constructor(callbacks: TimelineCallbacks) {
    this.callbacks = callbacks;
    this.steps = this.buildDefaultSteps();
  }

  public init(): void {
    const playBtn = document.getElementById('btn-timeline-play');
    const slider = document.getElementById('timeline-slider') as HTMLInputElement | null;
    const liveBtn = document.getElementById('btn-timeline-live');

    if (playBtn) {
      playBtn.onclick = () => {
        if (this.playing) {
          this.pause();
        } else {
          this.play();
        }
      };
    }

    if (slider) {
      slider.min = '0';
      slider.max = String(MAX_STEP);
      slider.step = '1';
      slider.value = '0';

      slider.oninput = e => {
        const nextVal = parseInt((e.target as HTMLInputElement).value, 10) || 0;
        if (this.playing) {
          this.pause();
        }
        this.setIndex(nextVal, true);
      };
    }

    if (liveBtn) {
      liveBtn.onclick = () => {
        this.pause();
        this.setIndex(0, true);
      };
    }

    this.syncDom();
  }

  public setSteps(steps: TimelineStepMeta[]): void {
    if (steps.length > 0) {
      this.steps = steps;
    } else {
      this.steps = this.buildDefaultSteps();
    }
    const maxAllowed = Math.max(0, this.steps.length - 1);
    if (this.activeIndex > maxAllowed) {
      this.activeIndex = 0;
    }
    this.syncDom();
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getActiveIndex(): number {
    return this.activeIndex;
  }

  public getActiveStep(): TimelineStepMeta {
    return (
      this.steps[this.activeIndex] || {
        index: this.activeIndex,
        hourLabel: this.activeIndex === 0 ? 'Ahora' : `+${this.activeIndex}h`,
        isLive: this.activeIndex === 0
      }
    );
  }

  public play(): void {
    if (this.playing) return;
    this.playing = true;
    this.callbacks.onPlaybackStateChange?.(true);

    // Si estamos al final (+12h), reiniciar desde el paso 0
    if (this.activeIndex >= this.getMaxStep()) {
      this.setIndex(0, true);
    }

    this.syncDom();
    this.timerId = setInterval(() => {
      const next = this.activeIndex >= this.getMaxStep() ? 0 : this.activeIndex + 1;
      this.setIndex(next, true);
    }, PLAY_INTERVAL_MS);
  }

  public pause(): void {
    if (!this.playing && !this.timerId) return;
    this.playing = false;
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.callbacks.onPlaybackStateChange?.(false);
    this.syncDom();
  }

  public resetToLive(emit = false): void {
    this.pause();
    this.setIndex(0, emit);
  }

  private setIndex(nextIndex: number, emit: boolean): void {
    const maxStep = this.getMaxStep();
    const clamped = Math.max(0, Math.min(nextIndex, maxStep));
    this.activeIndex = clamped;
    this.syncDom();
    if (emit) {
      this.callbacks.onFrameChange(this.activeIndex, this.getActiveStep());
    }
  }

  private getMaxStep(): number {
    return Math.min(MAX_STEP, Math.max(0, this.steps.length - 1));
  }

  private syncDom(): void {
    const bar = document.getElementById('radar-timeline');
    const playBtn = document.getElementById('btn-timeline-play');
    const iconPlay = document.getElementById('icon-timeline-play');
    const iconPause = document.getElementById('icon-timeline-pause');
    const slider = document.getElementById('timeline-slider') as HTMLInputElement | null;
    const labelEl = document.getElementById('timeline-time-label');
    const liveBtn = document.getElementById('btn-timeline-live');

    const maxStep = this.getMaxStep();
    const step = this.getActiveStep();

    if (bar) {
      bar.classList.toggle('is-forecast', this.activeIndex > 0);
    }

    if (playBtn) {
      playBtn.setAttribute('aria-label', this.playing ? 'Pausar línea de tiempo' : 'Reproducir pronóstico 12h');
      playBtn.setAttribute('title', this.playing ? 'Pausar animación' : 'Reproducir próximas 12 horas');
      playBtn.classList.toggle('active', this.playing);
    }

    if (iconPlay) iconPlay.style.display = this.playing ? 'none' : 'block';
    if (iconPause) iconPause.style.display = this.playing ? 'block' : 'none';

    if (slider) {
      slider.max = String(maxStep);
      slider.value = String(this.activeIndex);
      const pct = maxStep > 0 ? (this.activeIndex / maxStep) * 100 : 0;
      slider.style.setProperty('--timeline-progress', `${pct}%`);
    }

    if (labelEl) {
      if (this.activeIndex === 0) {
        labelEl.textContent = step.hourLabel && step.hourLabel !== 'Ahora'
          ? `Ahora · ${step.hourLabel}`
          : 'Ahora · En vivo';
      } else {
        labelEl.textContent = `${step.hourLabel} COT (+${this.activeIndex}h)`;
      }
    }

    if (liveBtn) {
      const showLiveAction = this.activeIndex > 0;
      liveBtn.classList.toggle('is-forecast-active', showLiveAction);
      liveBtn.setAttribute('aria-hidden', String(!showLiveAction));
    }
  }

  private buildDefaultSteps(): TimelineStepMeta[] {
    const out: TimelineStepMeta[] = [];
    for (let i = 0; i <= MAX_STEP; i++) {
      out.push({
        index: i,
        hourLabel: i === 0 ? 'Ahora' : `+${i}h`,
        isLive: i === 0
      });
    }
    return out;
  }
}
