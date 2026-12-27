import type { Gender } from './types.ts';

export interface AvatarPreset {
  url: string;
  label: string;
  gender: Gender;
}

export const CUSTOMER_AVATAR_PRESETS: AvatarPreset[] = [
  { url: '/avatars/avatar-f-1.svg', label: 'رز گلد', gender: 'female' },
  { url: '/avatars/avatar-f-2.svg', label: 'آلویی', gender: 'female' },
  { url: '/avatars/avatar-m-1.svg', label: 'لاجوردی', gender: 'male' },
  { url: '/avatars/avatar-m-2.svg', label: 'زمردی', gender: 'male' },
];

export const ALLOWED_AVATAR_URLS = new Set(CUSTOMER_AVATAR_PRESETS.map((p) => p.url));

export function getDefaultAvatarUrl(gender?: Gender): string {
  return gender === 'male' ? '/avatars/avatar-m-1.svg' : '/avatars/avatar-f-1.svg';
}
