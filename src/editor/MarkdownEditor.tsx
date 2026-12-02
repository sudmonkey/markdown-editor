import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import Link from '@tiptap/extension-link';
import Placeholder from '@tiptap/extension-placeholder';
import Table from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TaskItem from '@tiptap/extension-task-item';
import TaskList from '@tiptap/extension-task-list';
import StarterKit from '@tiptap/starter-kit';
import { EditorContent, useEditor } from '@tiptap/react';
import { common, createLowlight } from 'lowlight';
import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react';
import { saveImageToAssetsFolder } from '../fs/imageAssets';
import type { FsDirectoryHandle } from '../fs/types';
import { parseMarkdownToDoc } from '../markdown/parse';
import { serializeDocToMarkdown } from '../markdown/serialize';
import { EditorContext } from './EditorContext';
import { FindReplaceBar } from './components/FindReplaceBar';
import { SelectionBubbleMenu } from './components/SelectionBubbleMenu';
import { TableFloatingToolbar } from './components/TableFloatingToolbar';
import { TableGridPicker } from './components/TableGridPicker';
import { FindReplaceExtension, findReplacePluginKey } from './extensions/findReplace';
import { LocalImageNode } from './extensions/localImage';
import { MermaidNode } from './extensions/mermaid';
import { SlashCommandExtension } from './extensions/slashCommand';
import { AlignedTableCell, AlignedTableHeader, TableColumnAlignment } from './extensions/tableAlign';

const lowlight = createLowlight(common);

export interface OutlineHeading {
  index: number;
  level: number;
  text: string;
}

export interface MarkdownEditorHandle {
  getMarkdown: () => string;
  loadMarkdown: (markdown: string) => void;
  insertTable: (rows: number, cols: number) => void;
  insertMermaid: () => void;
  scrollToHeading: (headingIndex: number) => void;
  focus: () => void;
}

interface MarkdownEditorProps {
  initialMarkdown: string;
  sourceMode: boolean;
  resolvedTheme: 'light' | 'dark';
  folderHandle: FsDirectoryHandle | null;
  activeFilePath: string | null;
  findOpen: boolean;
  findShowReplace: boolean;
  onCloseFind: () => void;
  onToggleFindReplace: () => void;
  onDirtyChange: (markdown: string) => void;
  onOutlineChange: (headings: OutlineHeading[]) => void;
  onUnresolvedLocalImage: (src: string) => void;
  onNotify: (message: string) => void;
}

function extractHeadingsFromSource(source: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  let inFence = false;
  let index = 0;
  for (const line of source.split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (match) {
      headings.push({
        index,
        level: match[1].length,
        text: match[2].trim(),
      });
      index += 1;
    }
  }
  return headings;
}

function findAllStringMatches(
  text: string,
  query: string,
  caseSensitive: boolean,
): Array<{ start: number; end: number }> {
  if (!query) return [];
  const hay = caseSensitive ? text : text.toLowerCase();
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches: Array<{ start: number; end: number }> = [];
  let idx = 0;
  while (idx <= hay.length - needle.length) {
    const found = hay.indexOf(needle, idx);
    if (found === -1) break;
    matches.push({ start: found, end: found + needle.length });
    idx = found + Math.max(1, needle.length);
  }
  return matches;
}

export const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  (
    {
      initialMarkdown,
      sourceMode,
      resolvedTheme,
      folderHandle,
      activeFilePath,
      findOpen,
      findShowReplace,
      onCloseFind,
      onToggleFindReplace,
      onDirtyChange,
      onOutlineChange,
      onUnresolvedLocalImage,
      onNotify,
    },
    ref,
  ) => {
    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const sourceTextareaRef = useRef<HTMLTextAreaElement>(null);
    const suppressDirtyRef = useRef(false);
    const prevSourceModeRef = useRef(sourceMode);

    const [sourceText, setSourceText] = useState(initialMarkdown);
    const [slashTablePickerOpen, setSlashTablePickerOpen] = useState(false);

    // Keep fresh refs for ProseMirror event handlers (paste/drop)
    const folderHandleRef = useRef(folderHandle);
    folderHandleRef.current = folderHandle;
    const activeFilePathRef = useRef(activeFilePath);
    activeFilePathRef.current = activeFilePath;
    const onNotifyRef = useRef(onNotify);
    onNotifyRef.current = onNotify;

    // Find & replace state
    const [searchQuery, setSearchQuery] = useState('');
    const [replaceValue, setReplaceValue] = useState('');
    const [caseSensitive, setCaseSensitive] = useState(false);
    const [wysiwygMatchStats, setWysiwygMatchStats] = useState({ count: 0, active: 0 });
    const [sourceActiveMatch, setSourceActiveMatch] = useState(0);

    const openTablePicker = useCallback(() => {
      setSlashTablePickerOpen(true);
    }, []);

    const handleImageFiles = useCallback(
      async (files: File[], insertFn: (src: string, alt: string) => void) => {
        const imageFiles = files.filter((f) => f.type.startsWith('image/'));
        if (imageFiles.length === 0) return;

        const dir = folderHandleRef.current;
        if (!dir) {
          onNotifyRef.current(
            'Open a local folder first so pasted or dropped images can be saved to an assets/ folder.',
          );
          return;
        }

        for (const file of imageFiles) {
          try {
            const { relativeSrc, fileName } = await saveImageToAssetsFolder(
              dir,
              activeFilePathRef.current,
              file,
            );
            const alt = fileName.replace(/\.[^.]+$/, '');
            insertFn(relativeSrc, alt);
            onNotifyRef.current(`Saved image to ${relativeSrc}`);
          } catch (err) {
            onNotifyRef.current(
              `Failed to save image: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
        }
      },
      [],
    );

    const editor = useEditor({
      extensions: [
        StarterKit.configure({
          codeBlock: false,
        }),
        CodeBlockLowlight.configure({
          lowlight,
          defaultLanguage: null,
        }),
        Link.configure({
          openOnClick: true,
          autolink: true,
          linkOnPaste: true,
        }),
        TaskList,
        TaskItem.configure({
          nested: true,
        }),
        Table.configure({
          resizable: false,
        }),
        TableRow,
        AlignedTableHeader,
        AlignedTableCell,
        TableColumnAlignment,
        MermaidNode,
        LocalImageNode,
        FindReplaceExtension,
        SlashCommandExtension.configure({
          openTablePicker,
        }),
        Placeholder.configure({
          placeholder: 'Start writing Markdown, or type / to insert a table, Mermaid diagram, or block…',
        }),
      ],
      content: parseMarkdownToDoc(initialMarkdown),
      editorProps: {
        handlePaste: (view, event) => {
          const items = Array.from(event.clipboardData?.items ?? []);
          const files = items
            .filter((item) => item.kind === 'file' && item.type.startsWith('image/'))
            .map((item) => item.getAsFile())
            .filter((f): f is File => f !== null);

          if (files.length === 0) return false;
          event.preventDefault();
          void handleImageFiles(files, (src, alt) => {
            const node = view.state.schema.nodes.localImage.create({ src, alt });
            view.dispatch(view.state.tr.replaceSelectionWith(node));
          });
          return true;
        },
        handleDrop: (view, event) => {
          const files = Array.from(event.dataTransfer?.files ?? []).filter((f) =>
            f.type.startsWith('image/'),
          );
          if (files.length === 0) return false;
          event.preventDefault();
          void handleImageFiles(files, (src, alt) => {
            const node = view.state.schema.nodes.localImage.create({ src, alt });
            const coords = view.posAtCoords({ left: event.clientX, top: event.clientY });
            const tr = coords
              ? view.state.tr.insert(coords.pos, node)
              : view.state.tr.replaceSelectionWith(node);
            view.dispatch(tr);
          });
          return true;
        },
      },
      onUpdate: ({ editor: ed }) => {
        const headings: OutlineHeading[] = [];
        let idx = 0;
        ed.state.doc.descendants((node) => {
          if (node.type.name === 'heading') {
            headings.push({
              index: idx,
              level: Number(node.attrs.level ?? 1),
              text: node.textContent.trim() || '(Untitled heading)',
            });
            idx += 1;
          }
        });
        onOutlineChange(headings);

        const pluginState = findReplacePluginKey.getState(ed.state);
        if (pluginState) {
          setWysiwygMatchStats({
            count: pluginState.matches.length,
            active: pluginState.activeIndex,
          });
        }

        if (!suppressDirtyRef.current) {
          const md = serializeDocToMarkdown(ed.getJSON());
          onDirtyChange(md);
        }
      },
      onTransaction: ({ editor: ed }) => {
        const pluginState = findReplacePluginKey.getState(ed.state);
        if (pluginState) {
          setWysiwygMatchStats((prev) =>
            prev.count === pluginState.matches.length && prev.active === pluginState.activeIndex
              ? prev
              : { count: pluginState.matches.length, active: pluginState.activeIndex },
          );
        }
      },
    });

    // Extract initial outline once editor is ready
    useEffect(() => {
      if (!editor) return;
      const headings: OutlineHeading[] = [];
      let idx = 0;
      editor.state.doc.descendants((node) => {
        if (node.type.name === 'heading') {
          headings.push({
            index: idx,
            level: Number(node.attrs.level ?? 1),
            text: node.textContent.trim() || '(Untitled heading)',
          });
          idx += 1;
        }
      });
      onOutlineChange(headings);
    }, [editor, onOutlineChange]);

    // Synchronize WYSIWYG <-> Raw Source when toggling sourceMode
    useEffect(() => {
      if (!editor) return;
      if (prevSourceModeRef.current === sourceMode) return;
      prevSourceModeRef.current = sourceMode;

      if (sourceMode) {
        const md = serializeDocToMarkdown(editor.getJSON());
        setSourceText(md);
        onOutlineChange(extractHeadingsFromSource(md));
      } else {
        suppressDirtyRef.current = true;
        editor.commands.setContent(parseMarkdownToDoc(sourceText), false);
        suppressDirtyRef.current = false;
        const headings: OutlineHeading[] = [];
        let idx = 0;
        editor.state.doc.descendants((node) => {
          if (node.type.name === 'heading') {
            headings.push({
              index: idx,
              level: Number(node.attrs.level ?? 1),
              text: node.textContent.trim() || '(Untitled heading)',
            });
            idx += 1;
          }
        });
        onOutlineChange(headings);
      }
    }, [sourceMode, editor, sourceText, onOutlineChange]);

    // Sync search term to TipTap FindReplaceExtension when in WYSIWYG mode
    useEffect(() => {
      if (!editor) return;
      if (!findOpen || sourceMode) {
        editor.commands.clearSearch();
        return;
      }
      editor.commands.setSearchTerm(searchQuery, caseSensitive);
    }, [editor, findOpen, sourceMode, searchQuery, caseSensitive]);

    const sourceMatches = useMemo(
      () => (sourceMode && findOpen ? findAllStringMatches(sourceText, searchQuery, caseSensitive) : []),
      [sourceMode, findOpen, sourceText, searchQuery, caseSensitive],
    );

    useEffect(() => {
      if (sourceActiveMatch >= sourceMatches.length) {
        setSourceActiveMatch(0);
      }
    }, [sourceMatches.length, sourceActiveMatch]);

    const selectSourceMatch = useCallback(
      (idx: number) => {
        const match = sourceMatches[idx];
        const textarea = sourceTextareaRef.current;
        if (!match || !textarea) return;
        textarea.focus();
        textarea.setSelectionRange(match.start, match.end);
      },
      [sourceMatches],
    );

    const handleFindNext = () => {
      if (sourceMode) {
        if (sourceMatches.length === 0) return;
        const nextIdx = (sourceActiveMatch + 1) % sourceMatches.length;
        setSourceActiveMatch(nextIdx);
        selectSourceMatch(nextIdx);
      } else {
        editor?.commands.nextSearchMatch();
      }
    };

    const handleFindPrev = () => {
      if (sourceMode) {
        if (sourceMatches.length === 0) return;
        const prevIdx = (sourceActiveMatch - 1 + sourceMatches.length) % sourceMatches.length;
        setSourceActiveMatch(prevIdx);
        selectSourceMatch(prevIdx);
      } else {
        editor?.commands.prevSearchMatch();
      }
    };

    const handleReplaceOne = () => {
      if (sourceMode) {
        const match = sourceMatches[sourceActiveMatch];
        if (!match) return;
        const nextText =
          sourceText.slice(0, match.start) + replaceValue + sourceText.slice(match.end);
        setSourceText(nextText);
        onDirtyChange(nextText);
        onOutlineChange(extractHeadingsFromSource(nextText));
      } else {
        editor?.commands.replaceCurrentMatch(replaceValue);
      }
    };

    const handleReplaceAll = () => {
      if (sourceMode) {
        if (sourceMatches.length === 0) return;
        let result = sourceText;
        for (let i = sourceMatches.length - 1; i >= 0; i -= 1) {
          const m = sourceMatches[i];
          result = result.slice(0, m.start) + replaceValue + result.slice(m.end);
        }
        setSourceText(result);
        onDirtyChange(result);
        onOutlineChange(extractHeadingsFromSource(result));
      } else {
        editor?.commands.replaceAllMatches(replaceValue);
      }
    };

    useImperativeHandle(
      ref,
      () => ({
        getMarkdown: () => {
          if (sourceMode) return sourceText;
          if (!editor) return sourceText;
          return serializeDocToMarkdown(editor.getJSON());
        },
        loadMarkdown: (markdown: string) => {
          setSourceText(markdown);
          if (editor) {
            suppressDirtyRef.current = true;
            editor.commands.setContent(parseMarkdownToDoc(markdown), false);
            suppressDirtyRef.current = false;
            const headings: OutlineHeading[] = [];
            let idx = 0;
            editor.state.doc.descendants((node) => {
              if (node.type.name === 'heading') {
                headings.push({
                  index: idx,
                  level: Number(node.attrs.level ?? 1),
                  text: node.textContent.trim() || '(Untitled heading)',
                });
                idx += 1;
              }
            });
            onOutlineChange(headings);
          } else {
            onOutlineChange(extractHeadingsFromSource(markdown));
          }
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
          }
          if (sourceTextareaRef.current) {
            sourceTextareaRef.current.scrollTop = 0;
          }
        },
        insertTable: (rows: number, cols: number) => {
          if (sourceMode) {
            const header = `| ${Array.from({ length: cols }, (_, i) => `Column ${i + 1}`).join(' | ')} |`;
            const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
            const bodyRows = Array.from(
              { length: Math.max(1, rows - 1) },
              () => `| ${Array.from({ length: cols }, () => '   ').join(' | ')} |`,
            );
            const tableMd = `\n${[header, sep, ...bodyRows].join('\n')}\n`;
            const ta = sourceTextareaRef.current;
            const pos = ta?.selectionStart ?? sourceText.length;
            const next = sourceText.slice(0, pos) + tableMd + sourceText.slice(pos);
            setSourceText(next);
            onDirtyChange(next);
            return;
          }
          editor?.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
        },
        insertMermaid: () => {
          if (sourceMode) {
            const snippet = '\n```mermaid\ngraph TD\n  A[Start] --> B[End]\n```\n';
            const ta = sourceTextareaRef.current;
            const pos = ta?.selectionStart ?? sourceText.length;
            const next = sourceText.slice(0, pos) + snippet + sourceText.slice(pos);
            setSourceText(next);
            onDirtyChange(next);
            return;
          }
          editor?.chain().focus().insertMermaid().run();
        },
        scrollToHeading: (headingIndex: number) => {
          if (sourceMode) {
            const ta = sourceTextareaRef.current;
            if (!ta) return;
            const lines = sourceText.split('\n');
            let inFence = false;
            let currentIdx = 0;
            let charOffset = 0;
            for (const line of lines) {
              if (/^\s*```/.test(line)) {
                inFence = !inFence;
              } else if (!inFence && /^#{1,6}\s+/.test(line)) {
                if (currentIdx === headingIndex) {
                  ta.focus();
                  ta.setSelectionRange(charOffset, charOffset + line.length);
                  return;
                }
                currentIdx += 1;
              }
              charOffset += line.length + 1;
            }
            return;
          }

          const container = scrollContainerRef.current;
          if (!container) return;
          const headingEls = container.querySelectorAll('.ProseMirror h1, .ProseMirror h2, .ProseMirror h3, .ProseMirror h4, .ProseMirror h5, .ProseMirror h6');
          const target = headingEls[headingIndex];
          if (target instanceof HTMLElement) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        },
        focus: () => {
          if (sourceMode) {
            sourceTextareaRef.current?.focus();
          } else {
            editor?.commands.focus();
          }
        },
      }),
      [editor, sourceMode, sourceText, onDirtyChange, onOutlineChange],
    );

    const contextValue = useMemo(
      () => ({
        resolvedTheme,
        folderHandle,
        activeFilePath,
        reportUnresolvedLocalImage: onUnresolvedLocalImage,
        openTablePicker,
      }),
      [resolvedTheme, folderHandle, activeFilePath, onUnresolvedLocalImage, openTablePicker],
    );

    const activeMatchCount = sourceMode ? sourceMatches.length : wysiwygMatchStats.count;
    const activeMatchIdx = sourceMode ? sourceActiveMatch : wysiwygMatchStats.active;

    return (
      <EditorContext.Provider value={contextValue}>
        {findOpen && (
          <FindReplaceBar
            query={searchQuery}
            replacement={replaceValue}
            caseSensitive={caseSensitive}
            showReplace={findShowReplace}
            matchCount={activeMatchCount}
            activeMatchIndex={activeMatchIdx}
            onQueryChange={setSearchQuery}
            onReplacementChange={setReplaceValue}
            onToggleCaseSensitive={() => setCaseSensitive((c) => !c)}
            onToggleReplace={onToggleFindReplace}
            onNext={handleFindNext}
            onPrev={handleFindPrev}
            onReplaceOne={handleReplaceOne}
            onReplaceAll={handleReplaceAll}
            onClose={onCloseFind}
          />
        )}

        {sourceMode && (
          <textarea
            ref={sourceTextareaRef}
            className="source-editor"
            aria-label="Raw Markdown source editor"
            spellCheck={false}
            value={sourceText}
            onChange={(e) => {
              const val = e.target.value;
              setSourceText(val);
              onDirtyChange(val);
              onOutlineChange(extractHeadingsFromSource(val));
            }}
          />
        )}

        <div className="editor-scroll" ref={scrollContainerRef} hidden={sourceMode}>
          <div className="editor-canvas">
            {!sourceMode && editor && (
              <SelectionBubbleMenu editor={editor} scrollContainerRef={scrollContainerRef} />
            )}
            {!sourceMode && editor && (
              <TableFloatingToolbar editor={editor} scrollContainerRef={scrollContainerRef} />
            )}
            <EditorContent editor={editor} />
          </div>
        </div>

        {slashTablePickerOpen && (
          <div
            className="modal-backdrop no-print"
            onMouseDown={() => setSlashTablePickerOpen(false)}
          >
            <div
              style={{
                background: 'var(--bg-elevated)',
                borderRadius: 'var(--radius-md)',
                boxShadow: 'var(--shadow-lg)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <TableGridPicker
                onSelect={(rows, cols) => {
                  editor?.chain().focus().insertTable({ rows, cols, withHeaderRow: true }).run();
                }}
                onClose={() => setSlashTablePickerOpen(false)}
              />
            </div>
          </div>
        )}
      </EditorContext.Provider>
    );
  },
);

MarkdownEditor.displayName = 'MarkdownEditor';
