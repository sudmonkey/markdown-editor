import { FolderOpen, History, Image, X } from 'lucide-react';
import type { DraftRecord } from '../fs/types';

interface BannersProps {
  recoveryDraft: DraftRecord | null;
  onRecoverDraft: () => void;
  onDismissDraft: () => void;
  showLocalImageHint: boolean;
  onOpenFolderForImages: () => void;
  onDismissLocalImageHint: () => void;
}

export function Banners({
  recoveryDraft,
  onRecoverDraft,
  onDismissDraft,
  showLocalImageHint,
  onOpenFolderForImages,
  onDismissLocalImageHint,
}: BannersProps) {
  return (
    <>
      {recoveryDraft && (
        <div className="info-banner no-print" role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <History size={15} />
            <span>
              Unsaved draft found for <strong>{recoveryDraft.fileName}</strong> from{' '}
              {new Date(recoveryDraft.savedAt).toLocaleString()}.
            </span>
          </span>
          <div className="info-banner-actions">
            <button type="button" className="btn-primary" onClick={onRecoverDraft}>
              Restore Draft
            </button>
            <button type="button" className="btn-secondary" onClick={onDismissDraft}>
              Discard
            </button>
          </div>
        </div>
      )}

      {showLocalImageHint && (
        <div className="info-banner no-print" role="status">
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Image size={15} />
            <span>
              This document references local relative images. Open its containing folder to display them.
            </span>
          </span>
          <div className="info-banner-actions">
            <button
              type="button"
              className="btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={onOpenFolderForImages}
            >
              <FolderOpen size={13} /> Open Folder
            </button>
            <button
              type="button"
              className="icon-btn icon-btn-square"
              title="Dismiss"
              onClick={onDismissLocalImageHint}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}
    </>
  );
}
