import React from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { BottomSheet } from './BottomSheet';

interface ConfirmSheetProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  closeLabel?: string;
}

export const ConfirmSheet: React.FC<ConfirmSheetProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = true,
  closeLabel,
}) => {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={title}
      maxWidthClass="sm:max-w-md"
      closeLabel={closeLabel}
      footer={
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onClose}
            className="btn-base btn-secondary min-h-[48px] w-full"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className={`btn-base min-h-[48px] w-full font-extrabold ${
              destructive ? 'btn-danger' : 'btn-primary'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="flex items-start gap-3.5 py-1">
        <div
          className={`w-12 h-12 rounded-[var(--rc-radius-lg)] flex items-center justify-center shrink-0 ${
            destructive
              ? 'bg-[var(--rc-absent-soft)] text-[var(--rc-absent-ink)]'
              : 'bg-primary-soft text-primary'
          }`}
        >
          {destructive ? (
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          ) : (
            <Info className="w-5 h-5" aria-hidden="true" />
          )}
        </div>
        <p className="text-[15px] text-muted leading-relaxed pt-0.5">{description}</p>
      </div>
    </BottomSheet>
  );
};
