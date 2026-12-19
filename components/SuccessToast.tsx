import { useState } from 'react';
import { CheckCircleIcon } from '@phosphor-icons/react/dist/csr/CheckCircle';

const motionDuration = 320;
const holdDuration = 2000;
export const successToastDuration = motionDuration * 2 + holdDuration;

export default function SuccessToast({ startedAt, message }: { startedAt: number; message: string }) {
  const [elapsed] = useState(() => Math.max(0, performance.now() - startedAt));

  return (
    <div className="bill-created-toast pointer-events-none fixed z-[120] flex w-max items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm font-semibold text-text-main shadow-card"
      role="status" style={{ animationDuration: `${successToastDuration}ms`, animationDelay: `${-elapsed}ms` }}>
      <CheckCircleIcon size={20} className="shrink-0 text-success" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}
