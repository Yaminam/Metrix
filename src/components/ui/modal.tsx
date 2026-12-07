"use client";

import * as Dialog from "@radix-ui/react-dialog";

export function Modal({
  open,
  onClose,
  children,
  maxWidth = "max-w-xl",
  overlayClassName,
}: {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
  overlayClassName?: string;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay
          className={`modal-overlay fixed inset-0 z-50 ${overlayClassName ?? "bg-ink/25 backdrop-blur-[6px]"}`}
        />
        <Dialog.Content
          className={`modal-content fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] ${maxWidth} max-h-[calc(100dvh-2rem)] overflow-y-auto surface-panel bg-paper text-text shadow-[0_30px_80px_-28px_rgba(32,25,48,0.3)] focus:outline-none`}
        >
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export function ModalTitle({ children }: { children: React.ReactNode }) {
  return <Dialog.Title asChild>{children}</Dialog.Title>;
}

export function ModalDescription({ children }: { children: React.ReactNode }) {
  return <Dialog.Description asChild>{children}</Dialog.Description>;
}

export function ModalRow({
  label,
  helper,
  children,
}: {
  label: string;
  helper?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-2 border-b border-line px-6 py-5 sm:grid-cols-[130px_1fr] sm:gap-6">
      <p className="text-sm font-medium text-text sm:pt-2.5">{label}</p>
      <div>
        {children}
        {helper && <p className="mt-2 text-xs leading-relaxed text-text-muted">{helper}</p>}
      </div>
    </div>
  );
}
