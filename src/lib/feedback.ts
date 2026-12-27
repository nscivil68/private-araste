export type FeedbackChannel = 'new' | 'ok' | 'no' | 'info' | 'sms';

const SOUND_PREF_KEY = 'arasteh_alert_sound';
const VIBRATE_PREF_KEY = 'arasteh_alert_vibrate';

export interface AlertPreferences {
  soundEnabled: boolean;
  vibrateEnabled: boolean;
}

export function getAlertPreferences(): AlertPreferences {
  try {
    const sound = window.localStorage.getItem(SOUND_PREF_KEY);
    const vibrate = window.localStorage.getItem(VIBRATE_PREF_KEY);
    return {
      soundEnabled: sound !== '0',
      vibrateEnabled: vibrate !== '0',
    };
  } catch {
    return { soundEnabled: true, vibrateEnabled: true };
  }
}

export function setAlertPreferences(prefs: Partial<AlertPreferences>) {
  try {
    if (typeof prefs.soundEnabled === 'boolean') {
      window.localStorage.setItem(SOUND_PREF_KEY, prefs.soundEnabled ? '1' : '0');
    }
    if (typeof prefs.vibrateEnabled === 'boolean') {
      window.localStorage.setItem(VIBRATE_PREF_KEY, prefs.vibrateEnabled ? '1' : '0');
    }
  } catch {
    // ignore storage restriction
  }
}

export function getOsNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return window.Notification.permission;
}

export async function requestOsNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return window.Notification.permission;
  }
}

export function showOsNotification(title: string, body: string, tag?: string, onClick?: () => void) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (window.Notification.permission !== 'granted') return;
  try {
    const ntf = new window.Notification(title, {
      body,
      icon: '/arasteh-logo.svg',
      badge: '/arasteh-logo.svg',
      tag,
      dir: 'rtl',
      lang: 'fa',
    });
    ntf.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      onClick?.();
      ntf.close();
    };
  } catch {
    // Ignore mobile browsers that require ServiceWorkerRegistration.showNotification
  }
}

export function triggerTapHaptic(durationMs = 8) {
  const prefs = getAlertPreferences();
  if (!prefs.vibrateEnabled) return;
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate(durationMs);
    }
  } catch {
    // Ignore unsupported devices or browsers blocking vibration prior to gesture
  }
}

export function triggerNotificationFeedback(channel: FeedbackChannel, forcePlay = false) {
  const prefs = getAlertPreferences();

  // Mobile vibration pattern
  if (forcePlay || prefs.vibrateEnabled) {
    try {
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        if (channel === 'sms') navigator.vibrate([180, 70, 220, 70, 260]);
        else if (channel === 'new') navigator.vibrate([200, 100, 200, 100, 300]);
        else if (channel === 'ok') navigator.vibrate([140, 70, 160]);
        else if (channel === 'no') navigator.vibrate([320, 110, 320]);
        else navigator.vibrate([100, 50, 100]);
      }
    } catch {
      // Ignore unsupported devices
    }
  }

  // Crisp Web Audio chime (SMS-style double ping / status tone)
  if (forcePlay || prefs.soundEnabled) {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      const now = ctx.currentTime;

      const playTone = (freq: number, start: number, dur: number, vol = 0.09, type: OscillatorType = 'sine') => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + start);
        gain.gain.setValueAtTime(0.001, now + start);
        gain.gain.exponentialRampToValueAtTime(vol, now + start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + start);
        osc.stop(now + start + dur);
      };

      if (channel === 'sms') {
        // Classic bright SMS double-chime + harmonic shimmer
        playTone(1046.5, 0, 0.14, 0.1, 'triangle');
        playTone(1318.5, 0.09, 0.22, 0.08, 'sine');
        playTone(1046.5, 0.34, 0.14, 0.1, 'triangle');
        playTone(1567.98, 0.43, 0.32, 0.09, 'sine');
      } else if (channel === 'new') {
        playTone(587.33, 0, 0.14, 0.09);
        playTone(783.99, 0.14, 0.14, 0.09);
        playTone(987.77, 0.28, 0.26, 0.1);
      } else if (channel === 'ok') {
        playTone(523.25, 0, 0.14, 0.08);
        playTone(783.99, 0.12, 0.26, 0.09);
      } else if (channel === 'no') {
        playTone(311.13, 0, 0.2, 0.09, 'triangle');
        playTone(233.08, 0.22, 0.28, 0.09, 'triangle');
      } else {
        playTone(659.25, 0, 0.14, 0.07);
        playTone(880, 0.14, 0.18, 0.07);
      }

      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 1200);
    } catch {
      // Audio playback may be blocked prior to gesture
    }
  }
}
