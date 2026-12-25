import { useAuthentication } from '@nocobase/app-plugin-authentication/client';
import { useTranslation } from '@nocobase/i18n/client';
import { useEffect, useRef, type ReactElement } from 'react';

import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router';

import documentHtml from './console.txt?raw';

export default function PrismPage(): ReactElement | null {
  const { session } = useAuthentication();
  const { t } = useTranslation();
  const owner = session?.user.id;
  const frame = useRef<HTMLIFrameElement>(null);

  const navigate = useNavigate();

  useEffect(() => {
    const shell = document.getElementById('root');
    if (!shell || !owner) return;
    const wasHidden = shell.hidden;
    shell.hidden = true;
    const notify = (message: string) => {
      if (window.parent !== window) window.parent.postMessage(message, '*');
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source !== frame.current?.contentWindow ||
        event.origin !== window.location.origin
      )
        return;
      if (event.data === 'prism:return') {
        notify('prism:return');
        void navigate('/', { replace: true });
      }
    };
    window.addEventListener('message', receive);
    notify('prism:open');
    return () => {
      window.removeEventListener('message', receive);
      shell.hidden = wasHidden;
      notify('prism:close');
    };
  }, [owner, navigate]);

  useEffect(() => {
    if (!frame.current || !owner) return;
    const url = URL.createObjectURL(
      new Blob([documentHtml], { type: 'text/html;charset=utf-8' }),
    );
    frame.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [owner]);

  return owner
    ? createPortal(
        <iframe
          key={owner}
          ref={frame}
          // oxlint-disable-next-line react/iframe-missing-sandbox -- Trusted first-party bundle needs IndexedDB. This frame separates styles, not security origins.
          sandbox='allow-scripts allow-same-origin allow-forms allow-downloads allow-popups allow-modals'
          allow='clipboard-write'
          data-prism-user={owner}
          data-name={session?.user.name || session?.user.email}
          data-email={session?.user.email}
          title={t('navigation.prism')}
          className='fixed inset-0 block h-dvh w-full border-0'
        />,
        document.body,
      )
    : null;
}
