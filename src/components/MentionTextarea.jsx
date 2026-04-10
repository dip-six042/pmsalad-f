import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import { parseCommentTextToParts } from '../lib/mentions';

function mentionTokenLength(label, userId) {
  const safe = String(label || 'User').replace(/\]/g, '').replace(/@/g, '');
  return `@[${safe}](${userId})`.length;
}

/** DOM → wire string with @[label](id) tokens */
function serializeEditor(root) {
  if (!root) return '';
  if (
    root.childNodes.length === 1 &&
    root.firstChild?.nodeName === 'BR' &&
    !root.firstChild?.nextSibling
  ) {
    return '';
  }
  let s = '';
  function walk(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      s += node.nodeValue || '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    if (node.nodeName === 'BR') {
      s += '\n';
      return;
    }
    if (node.dataset?.mentionId) {
      const label =
        (node.dataset.mentionLabel || '').replace(/\]/g, '').replace(/@/g, '') ||
        (node.textContent || '').replace(/^@/, '');
      s += `@[${label}](${node.dataset.mentionId})`;
      return;
    }
    for (const c of node.childNodes) walk(c);
  }
  walk(root);
  return s;
}

function appendValueToEditor(editor, value) {
  editor.innerHTML = '';
  const parts = parseCommentTextToParts(value || '');
  for (const p of parts) {
    if (p.type === 'text') {
      if (p.text) editor.appendChild(document.createTextNode(p.text));
    } else {
      const span = document.createElement('span');
      span.contentEditable = 'false';
      span.dataset.mentionId = p.userId;
      span.dataset.mentionLabel = p.label;
      span.className =
        'text-blue-600 dark:text-blue-400 font-semibold rounded px-0.5 mx-px align-baseline select-none inline';
      span.textContent = `@${p.label}`;
      editor.appendChild(span);
    }
  }
  if (!editor.childNodes.length) {
    editor.appendChild(document.createElement('br'));
  }
}

function getSerializedCaretPosition(root) {
  const sel = window.getSelection();
  if (!sel.rangeCount || !root.contains(sel.anchorNode)) return 0;
  const anchorNode = sel.anchorNode;
  const anchorOffset = sel.anchorOffset;

  if (anchorNode === root && root.nodeType === Node.ELEMENT_NODE) {
    let pos = 0;
    for (let i = 0; i < anchorOffset; i++) {
      pos += serializedNodeLength(root.childNodes[i]);
    }
    return pos;
  }

  function mentionLen(el) {
    const label =
      (el.dataset?.mentionLabel || '').replace(/\]/g, '').replace(/@/g, '') ||
      (el.textContent || '').replace(/^@/, '');
    return mentionTokenLength(label, el.dataset.mentionId);
  }

  function walk(container) {
    let pos = 0;
    for (const c of container.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) {
        if (c === anchorNode) return pos + anchorOffset;
        pos += c.length;
        continue;
      }
      if (c.nodeType === Node.ELEMENT_NODE && c.dataset?.mentionId) {
        if (c === anchorNode || c.contains(anchorNode)) return pos + mentionLen(c);
        pos += mentionLen(c);
        continue;
      }
      if (c.nodeType === Node.ELEMENT_NODE) {
        if (c.contains(anchorNode)) {
          const inner = walk(c);
          return pos + inner;
        }
        pos += serializedNodeLength(c);
      }
    }
    return pos;
  }

  function serializedNodeLength(n) {
    if (n.nodeType === Node.TEXT_NODE) return n.length;
    if (n.nodeName === 'BR') return 1;
    if (n.nodeType === Node.ELEMENT_NODE && n.dataset?.mentionId) return mentionLen(n);
    let L = 0;
    for (const ch of n.childNodes) L += serializedNodeLength(ch);
    return L;
  }

  return walk(root);
}

function setSerializedCaret(root, targetPos) {
  const sel = window.getSelection();
  function walk(container) {
    for (const c of container.childNodes) {
      if (c.nodeType === Node.TEXT_NODE) {
        const len = c.length;
        if (targetPos <= len) {
          sel.removeAllRanges();
          const r = document.createRange();
          r.setStart(c, Math.max(0, targetPos));
          r.collapse(true);
          sel.addRange(r);
          return true;
        }
        targetPos -= len;
        continue;
      }
      if (c.nodeType === Node.ELEMENT_NODE && c.dataset?.mentionId) {
        const label =
          (c.dataset.mentionLabel || '').replace(/\]/g, '').replace(/@/g, '') ||
          (c.textContent || '').replace(/^@/, '');
        const tl = mentionTokenLength(label, c.dataset.mentionId);
        if (targetPos <= tl) {
          sel.removeAllRanges();
          const r = document.createRange();
          r.setStartAfter(c);
          r.collapse(true);
          sel.addRange(r);
          return true;
        }
        targetPos -= tl;
        continue;
      }
      if (c.nodeType === Node.ELEMENT_NODE) {
        if (c.nodeName === 'BR') {
          if (targetPos <= 1) {
            sel.removeAllRanges();
            const r = document.createRange();
            r.setStartBefore(c);
            r.collapse(true);
            sel.addRange(r);
            return true;
          }
          targetPos -= 1;
          continue;
        }
        if (walk(c)) return true;
      }
    }
    return false;
  }
  if (!walk(root)) {
    sel.removeAllRanges();
    const r = document.createRange();
    r.selectNodeContents(root);
    r.collapse(false);
    sel.addRange(r);
  }
}

/**
 * @param {object} props
 * @param {string} props.value — canonical @[Name](id) string for API
 * @param {(v: string) => void} props.onChange
 * @param {{ id: string, name?: string, email?: string }[]} props.candidates
 */
export default function MentionTextarea({
  value,
  onChange,
  candidates = [],
  className = '',
  placeholder,
  rows = 3,
  disabled,
  onKeyDown: onKeyDownProp,
  'aria-label': ariaLabel,
}) {
  const editorRef = useRef(null);
  const syncingRef = useRef(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [mentionStart, setMentionStart] = useState(null);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuRect, setMenuRect] = useState({ top: 0, left: 0, width: 0 });
  const [empty, setEmpty] = useState(!value?.trim());

  const minHeightPx = Math.max(88, (rows || 3) * 22);

  const filtered = useMemo(() => {
    const q = (query || '').toLowerCase();
    return candidates
      .filter((c) => {
        const name = (c.name || '').toLowerCase();
        const email = (c.email || '').toLowerCase();
        return !q || name.includes(q) || email.includes(q);
      })
      .slice(0, 8);
  }, [candidates, query]);

  useEffect(() => {
    if (menuOpen) setHighlightIdx(0);
  }, [query, menuOpen]);

  const updateMenuPosition = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setMenuRect({ top: r.bottom + 4, left: r.left, width: Math.min(Math.max(r.width, 220), 320) });
  }, []);

  const checkMentionState = useCallback(
    (text, cursorPos) => {
      const before = text.slice(0, cursorPos);
      const at = before.lastIndexOf('@');
      if (at < 0) {
        setMenuOpen(false);
        return;
      }
      const frag = before.slice(at + 1);
      if (frag.length > 0 && /\s/.test(frag)) {
        setMenuOpen(false);
        return;
      }
      setMentionStart(at);
      setQuery(frag);
      setMenuOpen(true);
      requestAnimationFrame(updateMenuPosition);
    },
    [updateMenuPosition],
  );

  const emitFromEditor = useCallback(() => {
    const el = editorRef.current;
    if (!el) return;
    const s = serializeEditor(el);
    setEmpty(!s.trim());
    onChange(s);
    const caret = getSerializedCaretPosition(el);
    checkMentionState(s, caret);
  }, [onChange, checkMentionState]);

  // Sync external value (e.g. clear after submit) → DOM
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const local = serializeEditor(el);
    const v = value || '';
    if (local === v) {
      if (!v && !el.childNodes.length) {
        appendValueToEditor(el, '');
        setEmpty(true);
      }
      return;
    }
    syncingRef.current = true;
    appendValueToEditor(el, v);
    setEmpty(!v.trim());
    requestAnimationFrame(() => {
      setSerializedCaret(el, v.length);
      syncingRef.current = false;
    });
  }, [value]);

  function handleInput() {
    if (syncingRef.current) return;
    emitFromEditor();
  }

  function handleSelect(member) {
    const el = editorRef.current;
    if (mentionStart == null || !el) return;
    const s = serializeEditor(el);
    const caret = getSerializedCaretPosition(el);
    const safe = String(member.name || 'User').replace(/\]/g, '').replace(/@/g, '');
    const token = `@[${safe}](${member.id})`;
    const newS = s.slice(0, mentionStart) + token + s.slice(caret);
    syncingRef.current = true;
    appendValueToEditor(el, newS);
    onChange(newS);
    setEmpty(!newS.trim());
    setMenuOpen(false);
    setMentionStart(null);
    const nextCaret = mentionStart + token.length;
    requestAnimationFrame(() => {
      setSerializedCaret(el, nextCaret);
      el.focus();
      syncingRef.current = false;
    });
  }

  function handleKeyDown(e) {
    if (menuOpen && filtered.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightIdx((i) => (i + 1) % filtered.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightIdx((i) => (i - 1 + filtered.length) % filtered.length);
        return;
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSelect(filtered[highlightIdx]);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMenuOpen(false);
        return;
      }
    }
    onKeyDownProp?.(e);
  }

  function handleClickSelect() {
    const el = editorRef.current;
    if (!el) return;
    const s = serializeEditor(el);
    const caret = getSerializedCaretPosition(el);
    checkMentionState(s, caret);
  }

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onScroll = () => updateMenuPosition();
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [menuOpen, updateMenuPosition]);

  useEffect(() => {
    function onClickOutside(ev) {
      if (!menuOpen) return;
      if (editorRef.current?.contains(ev.target)) return;
      if (ev.target.closest?.('[data-mention-menu]')) return;
      setMenuOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [menuOpen]);

  return (
    <div className="relative min-w-0 flex-1">
      <div
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={ariaLabel}
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder={placeholder || ''}
        onInput={handleInput}
        onKeyUp={handleClickSelect}
        onMouseUp={handleClickSelect}
        onKeyDown={handleKeyDown}
        onPaste={(e) => {
          e.preventDefault();
          const t = e.clipboardData.getData('text/plain') || '';
          document.execCommand('insertText', false, t);
        }}
        style={{ minHeight: minHeightPx }}
        className={[
          'w-full rounded-xl border border-dos-border bg-dos-surface2 px-3 py-2.5 text-sm leading-relaxed text-dos-text',
          'whitespace-pre-wrap break-words outline-none focus:ring-2 focus:ring-dos-accent/40 focus:border-dos-accent',
          empty ? 'mention-input-empty' : '',
          disabled ? 'opacity-50 pointer-events-none' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      />
      {menuOpen && filtered.length > 0 && (
        <ul
          data-mention-menu
          className="fixed z-[300] max-h-40 overflow-auto rounded-lg border border-dos-border bg-dos-surface shadow-lg py-1 text-xs"
          style={{ top: menuRect.top, left: menuRect.left, width: menuRect.width }}
          role="listbox"
        >
          {filtered.map((m, i) => (
            <li key={m.id} role="option" aria-selected={i === highlightIdx}>
              <button
                type="button"
                className={`w-full text-left px-2 py-1.5 transition-colors ${
                  i === highlightIdx
                    ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 ring-1 ring-inset ring-blue-500/30'
                    : 'text-dos-text hover:bg-blue-500/10 hover:text-blue-600 dark:hover:text-blue-400'
                }`}
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  handleSelect(m);
                }}
              >
                {m.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      <style>{`
        .mention-input-empty:before {
          content: attr(data-placeholder);
          color: var(--dos-muted, #9ca3af);
          pointer-events: none;
        }
        .mention-input-empty:focus:before {
          content: none;
        }
      `}</style>
    </div>
  );
}
