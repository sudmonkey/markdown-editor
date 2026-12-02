import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { App } from '../../App';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('WYSIWYG <-> Source mode toggle', () => {
  it('toggles cleanly between WYSIWYG and Raw Source mode via button and Ctrl+/', async () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<App />);
    });

    const toggleBtn = container.querySelector(
      'button[aria-label="Toggle Source Mode"]',
    ) as HTMLButtonElement | null;
    expect(toggleBtn).not.toBeNull();
    expect(toggleBtn?.textContent).toContain('WYSIWYG');

    const editorScroll = container.querySelector('.editor-scroll') as HTMLDivElement | null;
    expect(editorScroll).not.toBeNull();
    expect(editorScroll?.hidden).toBe(false);

    // Toggle to Source mode via button
    await act(async () => {
      toggleBtn?.click();
    });

    const textarea = container.querySelector(
      'textarea[aria-label="Raw Markdown source editor"]',
    ) as HTMLTextAreaElement | null;
    expect(textarea).not.toBeNull();
    expect(toggleBtn?.textContent).toContain('Source');
    // Source editor must be the sole scrollable container (not nested inside .editor-scroll)
    expect(editorScroll?.hidden).toBe(true);
    expect(editorScroll?.contains(textarea)).toBe(false);

    // Edit markdown in Source mode and switch back via Ctrl+/
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        'value',
      )?.set;
      setter?.call(textarea, '# Hello From Source\n\nSome **bold** text.');
      textarea?.dispatchEvent(new Event('input', { bubbles: true }));
    });

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
    });

    expect(toggleBtn?.textContent).toContain('WYSIWYG');
    expect(editorScroll?.hidden).toBe(false);
    expect(container.querySelector('textarea[aria-label="Raw Markdown source editor"]')).toBeNull();
    expect(container.querySelector('.ProseMirror h1')?.textContent).toBe('Hello From Source');
    expect(container.querySelector('.ProseMirror strong')?.textContent).toBe('bold');

    // Toggle back to Source mode again via Ctrl+/
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '/', ctrlKey: true, bubbles: true }));
    });
    const textareaAgain = container.querySelector(
      'textarea[aria-label="Raw Markdown source editor"]',
    ) as HTMLTextAreaElement | null;
    expect(textareaAgain?.value).toContain('# Hello From Source');
    expect(editorScroll?.hidden).toBe(true);
    expect(editorScroll?.contains(textareaAgain)).toBe(false);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
