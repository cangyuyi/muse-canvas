"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type Mention = { id: string; label: string; url?: string };

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function htmlFromValue(value: string, mentions: Mention[]) {
  if (!value) return "";
  const labels = mentions
    .map((m) => m.label)
    .sort((a, b) => b.length - a.length)
    .map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!labels.length) return esc(value).replace(/\n/g, "<br>");
  const re = new RegExp(`@(${labels.join("|")})`, "g");
  let out = "";
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(value))) {
    out += esc(value.slice(last, m.index)).replace(/\n/g, "<br>");
    const hit = mentions.find((x) => x.label === m![1]);
    out += `<span class="mention" contenteditable="false" data-id="${esc(hit?.id ?? "")}" data-label="${esc(m[1])}">@${esc(m[1])}</span>`;
    last = m.index + m[0].length;
  }
  out += esc(value.slice(last)).replace(/\n/g, "<br>");
  return out;
}

function serialize(root: Node): string {
  let out = "";
  root.childNodes.forEach((n) => {
    if (n.nodeType === Node.TEXT_NODE) {
      out += n.textContent ?? "";
    } else if (n.nodeType === Node.ELEMENT_NODE) {
      const el = n as HTMLElement;
      if (el.dataset?.mention) out += `@${el.dataset.mention}`;
      else if (el.tagName === "BR") out += "\n";
      else out += serialize(el);
    }
  });
  return out;
}

function caretRect() {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0).cloneRange();
  range.collapse(true);
  const rects = range.getClientRects();
  if (rects.length) return rects[rects.length - 1];
  const rect = range.getBoundingClientRect();
  return rect.width || rect.height ? rect : null;
}

export default function MentionEditor({
  value,
  mentions,
  placeholder,
  autoFocus,
  disabled,
  onChange,
  onInsertMention,
  onSubmit,
}: {
  value: string;
  mentions: Mention[];
  placeholder?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onChange: (text: string) => void;
  onInsertMention?: (m: Mention) => void;
  onSubmit?: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number; flip: boolean } | null>(null);
  const composing = useRef(false);
  const lastHtml = useRef("");

  const filtered = useMemo(
    () =>
      mentions.filter((m) =>
        query ? m.label.toLowerCase().includes(query.toLowerCase()) : true,
      ),
    [mentions, query],
  );

  const syncFromValue = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const html = htmlFromValue(value, mentions);
    if (html !== lastHtml.current) {
      el.innerHTML = html;
      lastHtml.current = html;
    }
  }, [value, mentions]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement === el) return;
    syncFromValue();
  }, [syncFromValue]);

  useEffect(() => {
    if (!autoFocus || disabled) return;
    const focus = () => {
      const el = ref.current;
      if (!el || document.activeElement === el) return;
      el.focus();
      const sel = window.getSelection();
      if (!sel) return;
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      sel.removeAllRanges();
      sel.addRange(r);
    };
    const t1 = setTimeout(focus, 30);
    const t2 = setTimeout(focus, 240);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [autoFocus, disabled]);

  const emit = () => {
    const el = ref.current;
    if (!el) return;
    const text = serialize(el).replace(/\u00a0/g, " ");
    lastHtml.current = el.innerHTML;
    onChange(text);
  };

  const openMenu = (q = "") => {
    const rect = caretRect();
    if (rect) {
      const flip = rect.bottom + 210 > window.innerHeight;
      setPos({
        x: Math.min(rect.left, window.innerWidth - 266),
        y: flip ? rect.top - 6 : rect.bottom + 6,
        flip,
      });
    }
    setQuery(q);
    setActive(0);
    setOpen(true);
  };

  const insert = (m: Mention) => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? "";
      const upto = text.slice(0, range.startOffset);
      const hit = /@([^\s@]*)$/.exec(upto);
      const len = hit ? hit[0].length : 1;
      const start = Math.max(0, range.startOffset - len);
      range.setStart(node, start);
      range.deleteContents();
    }
    const chip = document.createElement("span");
    chip.className = "mention";
    chip.contentEditable = "false";
    chip.dataset.id = m.id;
    chip.dataset.label = m.label;
    chip.textContent = `@${m.label}`;
    range.insertNode(chip);
    const space = document.createTextNode("\u00a0");
    chip.parentNode?.insertBefore(space, chip.nextSibling);
    const after = document.createRange();
    after.setStartAfter(space);
    after.collapse(true);
    sel.removeAllRanges();
    sel.addRange(after);
    setOpen(false);
    onInsertMention?.(m);
    emit();
  };

  return (
    <div className={`composer${disabled ? " is-locked" : ""}`}>
      <div
        ref={ref}
        className="composer__editor nodrag nowheel"
        contentEditable={!disabled}
        suppressContentEditableWarning
        data-placeholder={placeholder}
        spellCheck={false}
        onFocus={() => syncFromValue()}
        onCompositionStart={() => (composing.current = true)}
        onCompositionEnd={() => {
          composing.current = false;
          emit();
        }}
        onInput={() => {
          if (composing.current) return;
          emit();
          const sel = window.getSelection();
          if (sel && sel.rangeCount) {
            const r = sel.getRangeAt(0);
            const t = r.startContainer.textContent ?? "";
            const hit = /@([^\s@]*)$/.exec(t.slice(0, r.startOffset));
            if (hit) openMenu(hit[1]);
            else if (open) setOpen(false);
          }
        }}
        onKeyDown={(e) => {
          if (open) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, Math.max(0, filtered.length - 1)));
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") {
              if (filtered[active]) {
                e.preventDefault();
                insert(filtered[active]);
                return;
              }
            }
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              return;
            }
          }
          if (e.key === "@" && !composing.current) {
            setTimeout(() => openMenu(""), 0);
          }
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
            e.preventDefault();
            onSubmit?.();
          }
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData("text/plain");
          document.execCommand("insertText", false, text);
        }}
      />

      {open && pos
        ? createPortal(
            <div
              className="at-menu"
              style={{
                left: pos.x,
                top: pos.y,
                transform: pos.flip ? "translateY(-100%)" : undefined,
              }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <div className="at-menu__title">引用已连接的素材</div>
              {filtered.length === 0 ? (
                <div className="at-empty">还没有参考素材，点输入框上方的 + 添加</div>
              ) : null}
              {filtered.map((m, i) => (
                <button
                  key={m.id}
                  className={`at-item${i === active ? " is-active" : ""}`}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => insert(m)}
                >
                  {m.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.url} alt="" className="at-thumb" />
                  ) : (
                    <span className="at-thumb" />
                  )}
                  <span className="at-label">@{m.label}</span>
                  <span className="at-hint">作为参考</span>
                </button>
              ))}
              <div className="at-menu__foot">
                <span className="kbd">↑↓</span> 选择
                <span className="kbd">↵</span> 插入
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}