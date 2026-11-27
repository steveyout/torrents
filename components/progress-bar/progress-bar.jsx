'use client';

import './styles.css';

import NProgress from 'nprogress';
import { Suspense, useEffect } from 'react';

import { useRouter, usePathname, useSearchParams } from 'routes/hooks';

// ----------------------------------------------------------------------

export function ProgressBar() {
  useEffect(() => {
    NProgress.configure({ showSpinner: false });

    // Single global click event delegation instead of scanning DOM and attaching listeners to every link
    const handleDocumentClick = (event) => {
      const anchor = event.target?.closest?.('a[href]');
      if (!anchor) return;

      const href = anchor.getAttribute('href');
      const target = anchor.getAttribute('target');
      const rel = anchor.getAttribute('rel');

      if (href && href.startsWith('/') && target !== '_blank' && rel !== 'noopener') {
        const targetUrl = anchor.href;
        const currentUrl = window.location.href;

        if (targetUrl !== currentUrl) {
          NProgress.start();
        }
      }
    };

    document.addEventListener('click', handleDocumentClick, { passive: true });

    const originalPushState = window.history.pushState;
    window.history.pushState = function (...args) {
      NProgress.done();
      return originalPushState.apply(this, args);
    };

    return () => {
      document.removeEventListener('click', handleDocumentClick);
      window.history.pushState = originalPushState;
    };
  }, []); // Empty dependency array: runs only once on mount, preventing repeated listener/observer leaks

  return (
    <Suspense fallback={null}>
      <NProgressDone />
    </Suspense>
  );
}

// ----------------------------------------------------------------------

function NProgressDone() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    NProgress.done();
  }, [pathname, router, searchParams]);

  return null;
}
