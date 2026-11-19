"use client";

import { useEffect, useId, useState } from "react";
import { Modal } from "@/components/admin/modal";
import { adminMessages } from "@/lib/admin-messages";

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  error?: string | null;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = adminMessages.confirm,
  cancelLabel = adminMessages.cancel,
  tone = "danger",
  requireReason = false,
  reasonLabel = adminMessages.reason,
  reasonPlaceholder = adminMessages.reasonPlaceholder,
  error,
  busy = false,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const reasonId = useId();
  const [reason, setReason] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [internalBusy, setInternalBusy] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }

    void (async () => {
      setReason("");
      setValidationError(null);
    })();
  }, [open]);

  const isBusy = busy || internalBusy;

  async function handleConfirm() {
    if (isBusy) {
      return;
    }

    if (requireReason && reason.trim().length === 0) {
      setValidationError(adminMessages.reasonRequired);
      return;
    }

    setValidationError(null);
    setInternalBusy(true);

    try {
      await onConfirm(reason.trim());
    } catch {
      // The parent displays the request error and decides whether to close.
    } finally {
      setInternalBusy(false);
    }
  }

  const confirmClasses =
    tone === "danger"
      ? "inline-flex items-center justify-center rounded-xl bg-red-700 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      : "btn-primary px-4 py-2 text-xs";

  return (
    <Modal
      open={open}
      title={title}
      description={description}
      onClose={() => {
        if (!isBusy) {
          onClose();
        }
      }}
      footer={
        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isBusy}
            className="btn-secondary px-4 py-2 text-xs"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              void handleConfirm();
            }}
            disabled={isBusy}
            aria-busy={isBusy}
            className={confirmClasses}
          >
            {isBusy ? adminMessages.operationInProgress : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="space-y-3">
        {requireReason ? (
          <div className="space-y-1.5">
            <label
              htmlFor={reasonId}
              className="block text-xs font-semibold text-ink-soft"
            >
              {reasonLabel}
            </label>
            <textarea
              id={reasonId}
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                if (validationError) {
                  setValidationError(null);
                }
              }}
              placeholder={reasonPlaceholder}
              rows={3}
              required
              aria-required="true"
              aria-invalid={validationError ? "true" : undefined}
              aria-describedby={
                validationError ? `${reasonId}-error` : undefined
              }
              disabled={isBusy}
              className="input-surface min-h-24 resize-y text-sm"
            />
            {validationError ? (
              <p
                id={`${reasonId}-error`}
                role="alert"
                className="text-xs font-semibold text-red-700"
              >
                {validationError}
              </p>
            ) : null}
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50/80 px-3 py-2 text-xs font-medium text-red-800"
          >
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
