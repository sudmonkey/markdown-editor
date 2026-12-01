import { NodeViewWrapper, type NodeViewProps } from '@tiptap/react';
import { ImageOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { isRelativeImagePath, resolveImageBlobUrl } from '../../fs/imageAssets';
import { useEditorContext } from '../EditorContext';

export function LocalImageNodeView({ node }: NodeViewProps) {
  const { folderHandle, activeFilePath, reportUnresolvedLocalImage } = useEditorContext();
  const src = String(node.attrs.src ?? '');
  const alt = String(node.attrs.alt ?? '');
  const title = node.attrs.title ? String(node.attrs.title) : undefined;

  const isRelative = isRelativeImagePath(src);
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(isRelative ? null : src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isRelative) {
      setResolvedUrl(src);
      setFailed(false);
      return;
    }

    if (!folderHandle) {
      setResolvedUrl(null);
      setFailed(true);
      reportUnresolvedLocalImage(src);
      return;
    }

    let cancelled = false;
    let createdBlobUrl: string | null = null;

    void resolveImageBlobUrl(folderHandle, activeFilePath, src).then((blobUrl) => {
      if (cancelled) {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        return;
      }
      if (blobUrl) {
        createdBlobUrl = blobUrl;
        setResolvedUrl(blobUrl);
        setFailed(false);
      } else {
        setResolvedUrl(null);
        setFailed(true);
      }
    });

    return () => {
      cancelled = true;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [isRelative, src, folderHandle, activeFilePath, reportUnresolvedLocalImage]);

  return (
    <NodeViewWrapper as="span" className="local-image-wrapper">
      {resolvedUrl && !failed ? (
        <img
          src={resolvedUrl}
          alt={alt}
          title={title}
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="local-image-placeholder" title={src}>
          <ImageOff size={15} />
          <span>
            {alt ? `${alt} (${src})` : src}
            {isRelative && !folderHandle ? ' — open folder to view' : ' — image not found'}
          </span>
        </span>
      )}
    </NodeViewWrapper>
  );
}
