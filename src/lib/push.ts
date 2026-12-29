import { apiFetch } from './api';

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

export async function enableBackgroundPush(): Promise<{ enabled: boolean; reason?: string }> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { enabled: false, reason: 'این مرورگر اعلان پس‌زمینه را پشتیبانی نمی‌کند.' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { enabled: false, reason: 'مجوز اعلان داده نشد.' };

  const keyResponse = await apiFetch<{ enabled: boolean; publicKey?: string | null }>('/notifications/push-public-key');
  if (!keyResponse.enabled || !keyResponse.publicKey) {
    return { enabled: false, reason: 'کلید اعلان هنوز در تنظیمات سرور فعال نشده است.' };
  }

  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(keyResponse.publicKey) as unknown as BufferSource,
  });
  await apiFetch('/notifications/push-subscription', {
    method: 'POST',
    body: JSON.stringify(subscription.toJSON()),
  });
  return { enabled: true };
}

export async function disableBackgroundPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration('/');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await apiFetch('/notifications/push-subscription', {
    method: 'DELETE',
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  }).catch(() => {});
  await subscription.unsubscribe().catch(() => {});
}
