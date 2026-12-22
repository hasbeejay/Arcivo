import {
  createContext,
  memo,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUp,
  Square,
  Copy,
  Check,
  RotateCcw,
  Cloud,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from "lucide-react";
import Markdown from "react-markdown";
import { streamReply } from "../lib/friday";
import { apiErrorMessage } from "../lib/api";
import type { WorkspaceCollection } from "../data/workspace";
import "./workspace-tools.css";

export type Target = {
  type: "folder" | "collection" | "note" | "save";
  id: string;
  title: string;
};
export type Tool =
  | { type: "friday"; target: Target }
  | { type: "graph" }
  | { type: "smart"; collection?: WorkspaceCollection; folderId?: string };
export const Tools = createContext<(tool: Tool) => void>(() => {});

export function FridayButton({
  target,
  small = false,
}: {
  target: Target;
  small?: boolean;
}) {
  const open = useContext(Tools);
  return (
    <button
      type="button"
      className="friday-launch"
      aria-label={"Open with FRIDAY · " + target.title}
      title="Open with FRIDAY · Share this selection with Gemini"
      onClick={(event) => {
        event.stopPropagation();
        open({ type: "friday", target });
      }}
    >
      <Sparkles size={14} />
      {!small && "Open with FRIDAY"}
    </button>
  );
}

export function Panel({
  title,
  children,
  close,
  style = "",
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  style?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={"workspace-tool " + style}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        const box = ref.current!.getBoundingClientRect();
        if (
          e.target === ref.current &&
          (e.clientX < box.left ||
            e.clientX > box.right ||
            e.clientY < box.top ||
            e.clientY > box.bottom)
        )
          close();
      }}
    >
      <div className="tool-head">
        <strong>{title}</strong>
        <button type="button" aria-label="Close panel" onClick={close}>
          <X size={17} />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export type Line = { from: "You" | "FRIDAY"; text: string };
export function Friday({
  target,
  collections,
  close,
  flush,
}: {
  target: Target;
  collections: WorkspaceCollection[];
  close: () => void;
  flush: () => Promise<boolean>;
}) {
  const [scope, setScope] = useState("");
  const [expanded, setExpanded] = useState(false);
  return (
    <Panel
      title="FRIDAY"
      close={close}
      style={"friday-cloud " + (expanded ? "expanded" : "")}
    >
      <div className="friday-title">
        <Cloud size={24} />
        <strong className="truncate">{target.title}</strong>
        <button
          type="button"
          aria-label={expanded ? "Collapse chat" : "Expand chat"}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
        </button>
      </div>
      {target.type === "folder" && collections.length > 0 && (
        <select
          aria-label="Collection within folder"
          value={scope}
          onChange={(e) => setScope(e.target.value)}
        >
          <option value="">Entire folder</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · in this folder
            </option>
          ))}
        </select>
      )}
      <Conversation
        key={scope}
        scope={
          scope
            ? { type: "collection", id: scope, folderId: target.id }
            : { type: target.type, id: target.id }
        }
        expand={() => setExpanded(true)}
        flush={flush}
      />
    </Panel>
  );
}

function AnswerText({ text }: { text: string }) {
  return (
    <Markdown skipHtml disallowedElements={["img", "a"]} unwrapDisallowed>
      {text}
    </Markdown>
  );
}

const Reply = memo(function Reply({ text }: { text: string }) {
  const [label, setLabel] = useState("Copy");
  const reset = useRef<number>();
  useEffect(() => () => window.clearTimeout(reset.current), []);
  return (
    <div className="friday-answer" data-from="FRIDAY">
      <div className="reply-label">
        <Sparkles size={13} /> FRIDAY
        <button
          type="button"
          aria-label="Copy response"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(text);
              setLabel("Copied");
            } catch {
              setLabel("Copy failed");
            }
            window.clearTimeout(reset.current);
            reset.current = window.setTimeout(() => setLabel("Copy"), 1800);
          }}
        >
          {label === "Copied" ? <Check size={13} /> : <Copy size={13} />}
          {label}
        </button>
      </div>
      <AnswerText text={text} />
    </div>
  );
});

export function Conversation({
  scope,
  welcome,
  previous,
  remember,
  expand,
  flush,
}: {
  scope:
    { type: "chat" } | { type: Target["type"]; id: string; folderId?: string };
  welcome?: ReactNode;
  previous?: Line[];
  remember?: (lines: Line[]) => void;
  expand: () => void;
  flush: () => Promise<boolean>;
}) {
  const [lines, setLines] = useState<Line[]>(previous ?? []);
  const [question, setQuestion] = useState("");
  const [error, setError] = useState("");
  const [partial, setPartial] = useState(false);
  const general = scope.type === "chat";
  const [pending, setPending] = useState(!general && !previous?.length);
  const [draft, setDraft] = useState("");
  const [stopped, setStopped] = useState(false);
  const follow = useRef(true);
  const lastRequest = useRef("");
  const controller = useRef<AbortController>();
  const log = useRef<HTMLDivElement>(null);
  async function ask(text = "") {
    lastRequest.current = text;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    follow.current = true;
    setStopped(false);
    setDraft("");
    setPending(true);
    setError("");
    try {
      if (!general && !(await flush()))
        throw new Error("Save your note before asking FRIDAY.");
      if (request.signal.aborted) return;
      const result = await streamReply(
        {
          ...scope,
          question: text,
          history: JSON.stringify(lines.slice(-10)).slice(-16000),
        },
        request.signal,
        setDraft,
      );
      if (request.signal.aborted) return;
      const next = [...lines];
      if (text) next.push({ from: "You", text });
      next.push({ from: "FRIDAY", text: result.answer });
      setLines(next);
      remember?.(next);
      setPartial(!!result.partial);
    } catch (err) {
      if (!request.signal.aborted) setError(apiErrorMessage(err));
    } finally {
      if (!request.signal.aborted) {
        setDraft("");
        setPending(false);
      }
    }
  }
  useEffect(() => {
    const start =
      general || previous?.length
        ? undefined
        : window.setTimeout(() => void ask(), 0);
    return () => {
      window.clearTimeout(start);
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    const el = log.current;
    if (!el || !follow.current) return;
    if (lines.length < 2 && !lastRequest.current) el.scrollTop = 0;
    else el.scrollTop = el.scrollHeight;
  }, [lines, pending, draft]);
  return (
    <>
      <div
        ref={log}
        className="friday-log"
        role="log"
        aria-busy={pending}
        onScroll={(e) => {
          const el = e.currentTarget;
          follow.current =
            el.scrollHeight - el.clientHeight - el.scrollTop < 48;
        }}
      >
        {!lines.length && !pending && !error && !stopped && welcome}
        {lines.map((line, i) =>
          line.from === "You" ? (
            <p key={i} data-from="You">
              {line.text}
            </p>
          ) : (
            <Reply key={i} text={line.text} />
          ),
        )}
        {(pending || stopped || error) && lastRequest.current && (
          <p data-from="You">{lastRequest.current}</p>
        )}
        {pending && !draft && (
          <div className="friday-wait" role="status">
            <span aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {lastRequest.current ? "Thinking…" : "Reading your selection…"}
          </div>
        )}
        {draft && (
          <div className="friday-draft friday-answer" data-streaming={pending}>
            <div className="reply-label">
              <Sparkles size={13} /> FRIDAY
            </div>
            <AnswerText text={draft} />
          </div>
        )}
        {stopped && (
          <button
            type="button"
            className="friday-resume"
            onClick={() => void ask(lastRequest.current)}
          >
            <RotateCcw size={13} /> Response stopped · Try again
          </button>
        )}
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              className="underline"
              onClick={() => void ask(lastRequest.current)}
            >
              Retry
            </button>
          </p>
        )}
      </div>
      <small>
        Gemini ·{" "}
        {partial
          ? "Large selection shortened to an excerpt"
          : general
            ? "Chat only · No archive attached"
            : "Selected content and chat only"}
      </small>
      <form
        className="friday-question"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending && question.trim()) {
            expand();
            void ask(question.trim());
            setQuestion("");
          }
        }}
      >
        <input
          aria-label="Ask FRIDAY"
          placeholder="Ask FRIDAY anything…"
          maxLength={3000}
          value={question}
          onFocus={expand}
          onChange={(e) => {
            expand();
            setQuestion(e.target.value);
          }}
          autoComplete="off"
        />
        {pending ? (
          <button
            type="button"
            key="stop"
            title="Stop generating"
            aria-label="Stop generating"
            onClick={() => {
              controller.current?.abort();
              setPending(false);
              setStopped(true);
            }}
          >
            <Square size={14} fill="currentColor" />
          </button>
        ) : (
          <button
            key="send"
            type="submit"
            aria-label="Send message"
            disabled={pending || !question.trim()}
          >
            <ArrowUp size={17} />
          </button>
        )}
      </form>
    </>
  );
}
