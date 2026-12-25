/* ─────────────────────────────────────────────
   DLCO Buddy — the students' AI study assistant.
   Replies are turned into React elements, never
   into HTML, so nothing in them can run.
   ───────────────────────────────────────────── */
import React, { useEffect, useRef, useState } from './core/react.js';
import { api, getAuth } from './core/api.js';
import { Icon } from './components-react.jsx';

const WELCOME = `Hey there! 👋

I’m DLCO Buddy, your academic companion.

Stuck on a programming concept? Preparing for an interview? Need help understanding a difficult subject?

Don’t worry, we’ve got this! Ask me anything related to academics, and let’s figure it out together. 😊`;
const PROMPTS = [
  'Explain a programming concept.',
  'Help me debug my code.',
  'Teach me Data Structures and Algorithms.',
  'Explain Machine Learning.',
  'Prepare me for a technical interview.',
  'Help me understand DBMS.',
];
const OFFLINE = 'Oops! I’m having a little trouble connecting right now. Please try again in a moment. 😊';
const MAX_CHARS = 4000;

/* ── code highlighting ── */
const KEYWORDS = new Set(
  `abstract and as assert async await bool boolean break byte case catch char class const constexpr continue def default del delete do double elif else enum
  except export extends False final finally float for from func function global goto if implements import in include inline instanceof int interface is lambda let long
  namespace new None nonlocal not null nullptr or package pass private protected public raise return self short signed sizeof static std string String struct super
  switch template this throw throws True true false try typedef typename undefined union unsigned using var virtual void volatile while with yield`.split(/\s+/),
);
const SQL = new Set(
  `add all alter and as asc avg between by case check commit constraint count create database default delete desc distinct drop else end exists foreign from full group
  having in index inner insert int into is join key left like limit max min not null on or order outer primary references right rollback select set sum table then
  union unique update values varchar view when where`.split(/\s+/),
);
function Code({ text, lang }) {
  const sql = /sql/.test(lang);
  const hash = /^(py|python|sh|bash|shell|r|ruby|ya?ml)/.test(lang);
  const comment = sql ? '--.*|/\\*[\\s\\S]*?\\*/' : hash ? '#.*' : '//.*|/\\*[\\s\\S]*?\\*/';
  const token = new RegExp(`(${comment})|("(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`[^\`]*\`)|\\b(\\d[\\w.]*)\\b|([A-Za-z_]\\w*)`, 'g');
  const out = [];
  let last = 0;
  for (const m of text.matchAll(token)) {
    const [all, com, str, num, word] = m;
    const cls = com ? 'c' : str ? 's' : num ? 'n' : (sql ? SQL.has(word.toLowerCase()) : KEYWORDS.has(word)) ? 'k' : /^\s*\(/.test(text.slice(m.index + all.length, m.index + all.length + 4)) ? 'f' : null;
    if (!cls) continue;
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(
      <span key={m.index} className={`tok-${cls}`}>
        {all}
      </span>,
    );
    last = m.index + all.length;
  }
  out.push(text.slice(last));
  return <code>{out}</code>;
}

function CodeBlock({ text, lang }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };
  return (
    <div className="buddy-code">
      <div className="buddy-code-head">
        <span>{lang || 'code'}</span>
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre tabIndex={0}>
        <Code text={text} lang={lang} />
      </pre>
    </div>
  );
}

/* ── the Markdown that replies use ── */
function inline(text) {
  const out = [];
  const token = /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|(?<![\w*])\*([^\s*](?:(?:\*\*[^*\n]+\*\*|[^*\n])*[^\s*])?)\*(?![\w*])|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let last = 0;
  for (const m of text.matchAll(token)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = m.index;
    if (m[2]) out.push(<code key={k} className="code">{m[2]}</code>);
    else if (m[3]) out.push(<strong key={k}>{inline(m[3])}</strong>);
    else if (m[4]) out.push(<em key={k}>{inline(m[4])}</em>);
    else
      out.push(
        <a key={k} href={m[6]} target="_blank" rel="noopener noreferrer nofollow">
          {m[5]}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const FENCE = /^(\s*)(```+|~~~+)\s*([\w+#.-]*)/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const HEADING = /^\s*(#{1,6})\s+(.*?)\s*#*$/;
const RULE = /^\s*([-*_])(\s*\1){2,}\s*$/;
const TABLE_LINE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
const indentOf = (line) => line.match(/^\s*/)[0].length;

export function Markdown({ text }) {
  return <React.Fragment>{blocks(text.replace(/\r\n/g, '\n').replace(/\t/g, '    ').split('\n'))}</React.Fragment>;
}

function blocks(lines) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = i;
    let m;
    if (!line.trim()) {
      i++;
    } else if ((m = line.match(FENCE))) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(m[2]); i++) code.push(lines[i].slice(Math.min(m[1].length, indentOf(lines[i]))));
      i++;
      out.push(<CodeBlock key={key} text={code.join('\n')} lang={m[3].toLowerCase()} />);
    } else if ((m = line.match(HEADING))) {
      out.push(
        <p key={key} className="buddy-h" role="heading" aria-level={4}>
          {inline(m[2])}
        </p>,
      );
      i++;
    } else if (RULE.test(line)) {
      out.push(<hr key={key} />);
      i++;
    } else if (line.includes('|') && TABLE_LINE.test(lines[i + 1] || '') && lines[i + 1].includes('|')) {
      const head = cells(line);
      const rows = [];
      for (i += 2; i < lines.length && lines[i].includes('|'); i++) rows.push(cells(lines[i]));
      out.push(
        <div key={key} className="buddy-table">
          <table>
            <thead>
              <tr>{head.map((c, n) => <th key={n}>{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, n) => (
                <tr key={n}>{head.map((_, c) => <td key={c}>{inline(r[c] || '')}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*>/.test(line)) {
      const quote = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ''));
      out.push(<blockquote key={key}>{blocks(quote)}</blockquote>);
    } else if ((m = line.match(ITEM))) {
      // Items at this indent; anything indented further belongs to the item above it.
      const indent = m[1].length;
      const ordered = /\d/.test(m[2]);
      const start = parseInt(m[2], 10) || 1;
      const items = [];
      while (i < lines.length) {
        const it = lines[i].match(ITEM);
        if (it && indentOf(lines[i]) <= indent && /\d/.test(it[2]) === ordered) items.push([it[3]]);
        else if (indentOf(lines[i]) > indent && lines[i].trim()) items[items.length - 1].push(lines[i]);
        else if (!lines[i].trim() && i + 1 < lines.length && (indentOf(lines[i + 1]) > indent || (lines[i + 1].match(ITEM) && /\d/.test(lines[i + 1].match(ITEM)[2]) === ordered))) items[items.length - 1].push('');
        else break;
        i++;
      }
      const li = items.map(([first, ...rest], n) => {
        const depth = Math.min(...rest.filter((l) => l.trim()).map(indentOf));
        return (
          <li key={n}>
            {inline(first)}
            {rest.length > 0 && blocks(rest.map((l) => l.slice(depth)))}
          </li>
        );
      });
      out.push(ordered ? <ol key={key} start={start}>{li}</ol> : <ul key={key}>{li}</ul>);
    } else {
      const para = [line];
      for (i++; i < lines.length && lines[i].trim() && ![FENCE, HEADING, ITEM, RULE].some((r) => r.test(lines[i])) && !/^\s*>/.test(lines[i]) && !TABLE_LINE.test(lines[i + 1] || ''); i++) para.push(lines[i]);
      out.push(<p key={key}>{inline(para.map((l) => l.trim()).join('\n'))}</p>);
    }
  }
  return out;
}

/* ── waking up ──
   A free host puts the AI service to sleep when nobody uses it, and starting again takes up to a
   minute. So wake it when the chat opens, and hold questions until it is ready. */
const AWAKE_MS = 10 * 60 * 1000;
const GIVE_UP_MS = 100 * 1000;
let awakeUntil = 0;
let waking = null;
const stayAwake = () => { awakeUntil = Date.now() + AWAKE_MS; };
async function untilReady() {
  const giveUp = Date.now() + GIVE_UP_MS;
  for (;;) {
    try {
      await api('GET', '/chat/ready');
      return stayAwake();
    } catch (e) {
      if (e.code !== 'starting' || Date.now() > giveUp) throw e;
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
}
const wakeUp = async () => {
  if (Date.now() < awakeUntil) return;
  waking ??= untilReady().finally(() => { waking = null; });
  await waking;
};

/* ── conversation ──
   Kept in memory for this visit only, separately for each account, so it survives moving
   between pages but is never shown to someone else signing in on the same browser. */
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
const newChat = () => ({ id: newId(), messages: [], draft: '', busy: false });
const chats = {};

export default function DlcoBuddy({ user }) {
  const chat = (chats[user.id] ??= newChat());
  const [, redraw] = useState(0);
  const refresh = () => {
    redraw((n) => n + 1);
    chat.changed?.();
  };
  const log = useRef(null);
  const input = useRef(null);
  const demo = !!getAuth()?.demo;

  useEffect(() => {
    if (!demo) wakeUp().catch(() => {}); // a question will report the problem
  }, []);
  useEffect(() => {
    chat.changed = () => redraw((n) => n + 1); // a reply can arrive after the student has moved to another page and back
    return () => { chat.changed = null; };
  }, [chat]);
  useEffect(() => {
    const el = log.current;
    const last = el.querySelector('.buddy-msg:last-of-type');
    if (!chat.messages.length) return;
    // Show a new reply from its first line; otherwise stay at the bottom.
    const reply = !chat.busy && last && last.offsetHeight > el.clientHeight;
    el.scrollTo({ top: reply ? last.offsetTop - 12 : el.scrollHeight, behavior: 'smooth' });
  }, [chat.messages.length, chat.busy]);
  useEffect(() => {
    const el = input.current;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 140)}px`;
  }, [chat.draft]);

  const send = async (text) => {
    const message = text.trim();
    if (!message || chat.busy || demo) return;
    chat.messages.push({ from: 'me', text: message });
    chat.draft = '';
    chat.busy = true;
    refresh();
    const slow = setTimeout(() => { chat.waking = true; chat.changed?.(); }, 2500);
    try {
      await wakeUp();
      clearTimeout(slow);
      chat.waking = false;
      chat.changed?.();
      const { reply } = await api('POST', '/chat', { message, session_id: chat.id });
      stayAwake();
      chat.messages.push({ from: 'buddy', text: reply });
    } catch (e) {
      if (e.code === 'starting') awakeUntil = 0;
      chat.messages.push({ from: 'error', text: e.status ? e.message : OFFLINE });
      chat.draft = chat.draft || message; // ready to send again
    }
    clearTimeout(slow);
    chat.busy = chat.waking = false;
    chat.changed?.();
  };

  const clear = () => {
    api('DELETE', `/chat/${chat.id}`).catch(() => {}); // forgotten by the server later anyway
    Object.assign(chat, { id: newId(), messages: [], draft: '' });
    refresh();
    input.current.focus();
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(chat.draft);
    }
  };

  return (
    <section className="card flush buddy" aria-label="DLCO Buddy chat">
      <header className="buddy-head">
        <span className="buddy-logo">
          <Icon name="graduation-cap" />
        </span>
        <div>
          <h2>DLCO Buddy</h2>
          <p>Your friendly academic companion.</p>
        </div>
        {chat.messages.length > 0 && (
          <button type="button" className="buddy-clear" onClick={clear} disabled={chat.busy}>
            <Icon name="trash-2" /> Clear chat
          </button>
        )}
      </header>

      <div className="buddy-log" ref={log} role="log" aria-live="polite" tabIndex={0} aria-label="Conversation">
        <div className="buddy-msg buddy">
          <Markdown text={WELCOME} />
        </div>
        {chat.messages.map((m, i) => (
          <div key={i} className={`buddy-msg ${m.from}`}>
            {m.from === 'buddy' ? <Markdown text={m.text} /> : m.text}
          </div>
        ))}
        {chat.busy && (
          <div className="buddy-msg buddy buddy-typing" role="status" aria-label="DLCO Buddy is typing">
            <i></i>
            <i></i>
            <i></i>
            {chat.waking && <span>I’m just waking up. This can take up to a minute… ☕</span>}
          </div>
        )}
        {!chat.messages.length && (
          <div className="buddy-prompts">
            {PROMPTS.map((p) => (
              <button type="button" key={p} onClick={() => send(p)} disabled={demo}>
                {p}
              </button>
            ))}
          </div>
        )}
      </div>

      <form
        className="buddy-form"
        onSubmit={(e) => {
          e.preventDefault();
          send(chat.draft);
        }}
      >
        <textarea
          ref={input}
          className="textarea"
          rows={1}
          maxLength={MAX_CHARS}
          aria-label="Your question"
          placeholder={demo ? 'Sign in with a student account to chat' : 'Ask an academic question…'}
          disabled={demo}
          value={chat.draft}
          onChange={(e) => {
            chat.draft = e.target.value;
            refresh();
          }}
          onKeyDown={onKey}
        />
        <button type="submit" className="btn btn-primary btn-icon" aria-label="Send" disabled={demo || chat.busy || !chat.draft.trim()}>
          <Icon name="send" />
        </button>
      </form>
      <p className="buddy-note">DLCO Buddy can make mistakes, so check important answers. Please don’t share private details.</p>
    </section>
  );
}
