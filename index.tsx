
import React from 'react';
import ReactDOM from 'react-dom/client';
import AuthGate from './components/AuthGate';
import { markPwaReady, startPwaUpdates, usePwaUpdateStatus } from './lib/pwaUpdate';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
startPwaUpdates(rootElement);

function PwaApp() {
  const status = usePwaUpdateStatus();
  React.useEffect(markPwaReady, []);
  return (
    <>
      <div data-pwa-workspace><AuthGate /></div>
      {status !== 'idle' && (
        <div role="status" className="fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 whitespace-nowrap rounded-xl border border-secondary bg-surface px-4 py-2 text-sm font-semibold text-text-main shadow-card">
          {status === 'updating' ? 'Đang cập nhật ứng dụng' : 'Đã cập nhật phiên bản mới'}
        </div>
      )}
    </>
  );
}
root.render(
  <React.StrictMode>
    <PwaApp />
  </React.StrictMode>
);
