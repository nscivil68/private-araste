import { getAuthToken } from './api';

export interface ProjectZipDownloadResult {
  mode: 'ticket' | 'blob';
  ticketUrl?: string;
}

export async function downloadProjectZip(): Promise<ProjectZipDownloadResult> {
  const token = getAuthToken();
  if (!token) {
    throw new Error('برای دانلود فایل پروژه ابتدا با حساب مدیر وارد شوید.');
  }

  // Prefer a short-lived, single-use server ticket so the browser can perform a native
  // attachment download without relying on a large JS blob: URL that preview frames may cancel.
  try {
    const ticketRes = await fetch('/api/v1/admin/export-project-zip/ticket', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (ticketRes.status === 401 || ticketRes.status === 403) {
      const errBody = await ticketRes.json().catch(() => ({}));
      throw new Error(errBody.message || 'برای دانلود فایل پروژه باید با حساب مدیر وارد شوید.');
    }
    if (ticketRes.ok) {
      const payload = (await ticketRes.json().catch(() => null)) as { url?: string } | null;
      if (payload?.url && payload.url.startsWith('/api/v1/admin/export-project-zip?ticket=')) {
        const a = document.createElement('a');
        a.href = payload.url;
        a.download = 'arasteh-project.zip';
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
        return { mode: 'ticket', ticketUrl: payload.url };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('حساب مدیر')) {
      throw err;
    }
    // Fall through to Bearer blob download if ticket issuance is temporarily unavailable
  }

  const res = await fetch('/api/v1/admin/export-project-zip', {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.message || 'خطا در آماده‌سازی فایل زیپ پروژه');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'arasteh-project.zip';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return { mode: 'blob' };
}
