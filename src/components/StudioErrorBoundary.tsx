import { Component, type ErrorInfo, type ReactNode } from 'react';
import { reportClientError } from '../lib/studioHelpers';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class StudioErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error?.message || 'خطای غیرمنتظره در نمایش صفحه' };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    reportClientError({
      message: error?.message || 'React render error',
      source: 'StudioErrorBoundary',
      stack: `${error?.stack || ''}\n${info?.componentStack || ''}`,
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--bg)] text-[var(--ink)] p-6">
          <div className="max-w-md w-full rounded-2xl border border-[var(--line)] bg-[var(--card)] p-6 text-center space-y-3">
            <h1 className="text-base font-extrabold">مشکل موقت در بارگذاری این بخش</h1>
            <p className="text-xs text-[var(--mut)] leading-relaxed">
              جزئیات این خطا به‌صورت خودکار در بخش «لاگ‌ها و خطاها»ی استودیو مدیریت ثبت شد.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-xs font-bold text-white"
            >
              بارگذاری مجدد صفحه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
