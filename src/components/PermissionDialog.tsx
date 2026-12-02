import { useEffect } from 'react';

interface PermissionDialogProps {
  fileName: string;
  onGrantPermission: () => void;
  onCancel: () => void;
}

export function PermissionDialog({
  fileName,
  onGrantPermission,
  onCancel,
}: PermissionDialogProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onCancel]);

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permission-title"
    >
      <div className="modal-card">
        <h3 id="permission-title">Permission required</h3>
        <p>
          Simple Markdown Editor needs permission to open <strong>{fileName}</strong>.
        </p>
        <div className="modal-actions">
          <button type="button" className="btn-secondary" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-primary" autoFocus onClick={onGrantPermission}>
            Grant Permission
          </button>
        </div>
      </div>
    </div>
  );
}
