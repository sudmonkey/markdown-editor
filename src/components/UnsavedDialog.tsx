interface UnsavedDialogProps {
  fileName: string;
  onSaveAndContinue: () => void;
  onDiscardAndContinue: () => void;
  onCancel: () => void;
}

export function UnsavedDialog({
  fileName,
  onSaveAndContinue,
  onDiscardAndContinue,
  onCancel,
}: UnsavedDialogProps) {
  return (
    <div className="modal-backdrop no-print" role="dialog" aria-modal="true" aria-labelledby="unsaved-title">
      <div className="modal-card">
        <h3 id="unsaved-title">Unsaved changes</h3>
        <p>
          <strong>{fileName}</strong> has unsaved edits. Would you like to save before continuing?
        </p>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-secondary" onClick={onDiscardAndContinue}>
            Discard
          </button>
          <button type="button" className="btn-primary" onClick={onSaveAndContinue}>
            Save &amp; Continue
          </button>
        </div>
      </div>
    </div>
  );
}
