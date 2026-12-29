/**
 * 🔔 JAM System Pro - Audio Alert & Screen Wake Lock Service
 * Provides noise-resistant Web Audio API synthesized chimes and Screen Wake Lock management.
 * Zero external audio file dependencies to guarantee 100% offline reliability.
 */

import { useEffect } from 'react';

class AudioAlertService {
  private audioCtx: AudioContext | null = null;
  private wakeLockSentinel: any = null;
  private isWakeLockRequested = false;
  private storageKey = 'jam_audio_alerts_enabled';

  constructor() {
    // Listen for visibility changes to auto-reacquire screen wake lock if active
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.isWakeLockRequested) {
          this.acquireWakeLock().catch(err => {
            console.warn('⚠️ [WakeLock] Re-acquisition warning on visibility change:', err);
          });
        }
      });
    }
  }

  // =========================================================================
  // 🔊 Audio Preference & Toggling
  // =========================================================================

  public isAudioEnabled(): boolean {
    if (typeof window === 'undefined') return true;
    try {
      const stored = localStorage.getItem(this.storageKey);
      return stored !== 'false';
    } catch {
      return true;
    }
  }

  public setAudioEnabled(enabled: boolean): void {
    if (typeof window === 'undefined') return;
    try {
      localStorage.setItem(this.storageKey, enabled ? 'true' : 'false');
    } catch (e) {
      console.warn('Could not persist audio setting:', e);
    }
  }

  public toggleAudio(): boolean {
    const next = !this.isAudioEnabled();
    this.setAudioEnabled(next);
    if (next) {
      this.playChimeSequence([880, 1175], [0.1, 0.2]);
    }
    return next;
  }

  // =========================================================================
  // 🎵 Web Audio API Synthesis Engine (Zero external network dependencies)
  // =========================================================================

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return null;
      if (!this.audioCtx) {
        this.audioCtx = new AudioContextClass();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch (e) {
      console.warn('Web Audio API not accessible:', e);
      return null;
    }
  }

  /**
   * Synthesize a clean, pleasant multi-tone sequence
   */
  public playChimeSequence(frequencies: number[], durations: number[], type: OscillatorType = 'sine'): void {
    if (!this.isAudioEnabled()) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    try {
      let startTime = ctx.currentTime + 0.05;

      frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const duration = durations[idx] || 0.15;

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startTime);

        // Envelope: soft attack, exponential release to avoid clicks
        gain.gain.setValueAtTime(0.0001, startTime);
        gain.gain.exponentialRampToValueAtTime(0.35, startTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(startTime);
        osc.stop(startTime + duration + 0.05);

        startTime += duration * 0.75; // Slight overlap for smooth harmonic chime
      });
    } catch (err) {
      console.warn('Audio playback error:', err);
    }
  }

  /**
   * 🔔 High-priority Customer Access Request Chime (Modern POS Chime: 880Hz -> 1175Hz -> 1318Hz)
   */
  public playAccessRequestAlert(): void {
    // A5 (880Hz) -> D6 (1175Hz) -> E6 (1318Hz)
    this.playChimeSequence([880, 1175, 1318], [0.12, 0.14, 0.25], 'sine');
  }

  /**
   * 🛍️ New Confirmed Self-Order Received Chime (Energetic upward tri-tone)
   */
  public playOrderReceivedAlert(): void {
    // C6 (1046Hz) -> E6 (1318Hz) -> G6 (1568Hz)
    this.playChimeSequence([1046, 1318, 1568], [0.1, 0.12, 0.3], 'triangle');
  }

  /**
   * 🚚 Order Fulfillment Dispatched / Status Changed Sound
   */
  public playFulfillmentAlert(): void {
    this.playChimeSequence([784, 988, 1175], [0.08, 0.08, 0.2], 'sine');
  }

  // =========================================================================
  // ⚡ Screen Wake Lock API (Prevents screen auto-lock / sleep on POS & Dashboards)
  // =========================================================================

  public async acquireWakeLock(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) {
      console.info('Screen Wake Lock API is not supported in this browser environment.');
      return false;
    }

    try {
      this.isWakeLockRequested = true;
      if (this.wakeLockSentinel && !this.wakeLockSentinel.released) {
        return true;
      }
      this.wakeLockSentinel = await (navigator as any).wakeLock.request('screen');
      this.wakeLockSentinel.addEventListener('release', () => {
        // console.log('Screen Wake Lock was released');
      });
      // console.log('✅ Screen Wake Lock acquired successfully');
      return true;
    } catch (err: any) {
      console.warn('⚠️ Could not acquire Screen Wake Lock:', err?.message || err);
      return false;
    }
  }

  public async releaseWakeLock(): Promise<void> {
    this.isWakeLockRequested = false;
    if (this.wakeLockSentinel && !this.wakeLockSentinel.released) {
      try {
        await this.wakeLockSentinel.release();
        this.wakeLockSentinel = null;
        // console.log('Screen Wake Lock released explicitly');
      } catch (err) {
        console.warn('Error releasing wake lock:', err);
      }
    }
  }

  public isWakeLockActive(): boolean {
    return Boolean(this.wakeLockSentinel && !this.wakeLockSentinel.released);
  }
}

export const audioAlertService = new AudioAlertService();

/**
 * React Hook for declarative Screen Wake Lock handling in POS & Cashier screens
 */
export function useScreenWakeLock(enabled: boolean = true) {
  useEffect(() => {
    if (!enabled) return;

    audioAlertService.acquireWakeLock().catch(err => {
      console.warn('Wake lock hook acquisition notice:', err);
    });

    return () => {
      audioAlertService.releaseWakeLock().catch(err => {
        console.warn('Wake lock hook release notice:', err);
      });
    };
  }, [enabled]);
}
