import { Extension } from '@tiptap/core';
import type { Node as PmNode } from '@tiptap/pm/model';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';

export interface SearchMatch {
  from: number;
  to: number;
}

export interface FindReplaceState {
  query: string;
  caseSensitive: boolean;
  activeIndex: number;
  matches: SearchMatch[];
}

export const findReplacePluginKey = new PluginKey<FindReplaceState>('findReplace');

function computeMatches(doc: PmNode, query: string, caseSensitive: boolean): SearchMatch[] {
  if (!query) return [];
  const matches: SearchMatch[] = [];
  const needle = caseSensitive ? query : query.toLowerCase();

  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const haystack = caseSensitive ? node.text : node.text.toLowerCase();
    let idx = 0;
    while (idx <= haystack.length - needle.length) {
      const found = haystack.indexOf(needle, idx);
      if (found === -1) break;
      matches.push({
        from: pos + found,
        to: pos + found + needle.length,
      });
      idx = found + Math.max(1, needle.length);
    }
  });

  return matches;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    findReplace: {
      setSearchTerm: (query: string, caseSensitive?: boolean) => ReturnType;
      nextSearchMatch: () => ReturnType;
      prevSearchMatch: () => ReturnType;
      replaceCurrentMatch: (replacement: string) => ReturnType;
      replaceAllMatches: (replacement: string) => ReturnType;
      clearSearch: () => ReturnType;
    };
  }
}

export const FindReplaceExtension = Extension.create({
  name: 'findReplace',

  addCommands() {
    return {
      setSearchTerm:
        (query: string, caseSensitive?: boolean) =>
        ({ state, dispatch }) => {
          const prev = findReplacePluginKey.getState(state);
          const cs = caseSensitive ?? prev?.caseSensitive ?? false;
          if (dispatch) {
            dispatch(
              state.tr.setMeta(findReplacePluginKey, {
                type: 'set',
                query,
                caseSensitive: cs,
              }),
            );
          }
          return true;
        },

      nextSearchMatch:
        () =>
        ({ state, dispatch, view }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const nextIdx = (pluginState.activeIndex + 1) % pluginState.matches.length;
          if (dispatch) {
            const tr = state.tr.setMeta(findReplacePluginKey, {
              type: 'index',
              activeIndex: nextIdx,
            });
            dispatch(tr);
            const target = pluginState.matches[nextIdx];
            if (target && view) {
              const dom = view.domAtPos(target.from).node;
              const el = dom instanceof HTMLElement ? dom : dom.parentElement;
              el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            }
          }
          return true;
        },

      prevSearchMatch:
        () =>
        ({ state, dispatch, view }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const len = pluginState.matches.length;
          const prevIdx = (pluginState.activeIndex - 1 + len) % len;
          if (dispatch) {
            const tr = state.tr.setMeta(findReplacePluginKey, {
              type: 'index',
              activeIndex: prevIdx,
            });
            dispatch(tr);
            const target = pluginState.matches[prevIdx];
            if (target && view) {
              const dom = view.domAtPos(target.from).node;
              const el = dom instanceof HTMLElement ? dom : dom.parentElement;
              el?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            }
          }
          return true;
        },

      replaceCurrentMatch:
        (replacement: string) =>
        ({ state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          const match = pluginState.matches[pluginState.activeIndex];
          if (!match) return false;
          if (dispatch) {
            const tr = state.tr.insertText(replacement, match.from, match.to);
            dispatch(tr);
          }
          return true;
        },

      replaceAllMatches:
        (replacement: string) =>
        ({ state, dispatch }) => {
          const pluginState = findReplacePluginKey.getState(state);
          if (!pluginState || pluginState.matches.length === 0) return false;
          if (dispatch) {
            const tr = state.tr;
            // Replace from end to start so positions remain valid
            for (let i = pluginState.matches.length - 1; i >= 0; i -= 1) {
              const m = pluginState.matches[i];
              tr.insertText(replacement, m.from, m.to);
            }
            dispatch(tr);
          }
          return true;
        },

      clearSearch:
        () =>
        ({ state, dispatch }) => {
          if (dispatch) {
            dispatch(state.tr.setMeta(findReplacePluginKey, { type: 'clear' }));
          }
          return true;
        },
    };
  },

  addProseMirrorPlugins() {
    return [
      new Plugin<FindReplaceState>({
        key: findReplacePluginKey,
        state: {
          init: () => ({
            query: '',
            caseSensitive: false,
            activeIndex: 0,
            matches: [],
          }),
          apply: (tr, value, _oldState, newState) => {
            const meta = tr.getMeta(findReplacePluginKey) as
              | { type: 'set'; query: string; caseSensitive: boolean }
              | { type: 'index'; activeIndex: number }
              | { type: 'clear' }
              | undefined;

            if (meta?.type === 'clear') {
              return { query: '', caseSensitive: value.caseSensitive, activeIndex: 0, matches: [] };
            }

            if (meta?.type === 'set') {
              const matches = computeMatches(newState.doc, meta.query, meta.caseSensitive);
              return {
                query: meta.query,
                caseSensitive: meta.caseSensitive,
                activeIndex: matches.length > 0 ? 0 : 0,
                matches,
              };
            }

            if (meta?.type === 'index') {
              return {
                ...value,
                activeIndex: meta.activeIndex,
              };
            }

            if (tr.docChanged && value.query) {
              const matches = computeMatches(newState.doc, value.query, value.caseSensitive);
              const activeIndex = matches.length === 0 ? 0 : Math.min(value.activeIndex, matches.length - 1);
              return {
                ...value,
                matches,
                activeIndex,
              };
            }

            return value;
          },
        },
        props: {
          decorations(state) {
            const pluginState = findReplacePluginKey.getState(state);
            if (!pluginState || pluginState.matches.length === 0) {
              return DecorationSet.empty;
            }

            const decorations = pluginState.matches.map((m, idx) =>
              Decoration.inline(m.from, m.to, {
                class: idx === pluginState.activeIndex ? 'search-match-active' : 'search-match',
              }),
            );

            return DecorationSet.create(state.doc, decorations);
          },
        },
      }),
    ];
  },
});
