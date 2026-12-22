import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ArrowUp,
  Cloud,
  Maximize2,
  Minimize2,
  Sparkles,
  X,
} from "lucide-react";
import { api, apiErrorMessage } from "../lib/api";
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

export function Conversation({
  scope,
  welcome,
  previous,
  remember,
  expand,
  flush,
}: {
  scope: { type: "chat" } | { type: Target["type"]; id: string; folderId?: string };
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
  const lastRequest = useRef("");
  const controller = useRef<AbortController>();
  const log = useRef<HTMLDivElement>(null);
  async function ask(text = "") {
    lastRequest.current = text;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    setPending(true);
    setError("");
    try {
      if (!general && !(await flush()))
        throw new Error("Save your note before asking FRIDAY.");
      if (request.signal.aborted) return;
      const result = await api.post(
        "/friday",
        {
          ...scope,
          question: text,
          history: JSON.stringify(lines.slice(-10)).slice(-16000),
        },
        { signal: request.signal, timeout: 50000 },
      );
      if (request.signal.aborted) return;
      const next = [...lines];
      if (text) next.push({ from: "You", text });
      next.push({ from: "FRIDAY", text: result.data.answer });
      setLines(next);
      remember?.(next);
      if (text) setQuestion("");
      setPartial(!!result.data.partial);
    } catch (err) {
      if (!request.signal.aborted) setError(apiErrorMessage(err));
    } finally {
      if (!request.signal.aborted) setPending(false);
    }
  }
  useEffect(() => {
    const start = general || previous?.length ? undefined : window.setTimeout(() => void ask(), 0);
    return () => {
      window.clearTimeout(start);
      controller.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (log.current)
      log.current.scrollTop = lines.length < 2 ? 0 : log.current.scrollHeight;
  }, [lines, pending]);
  return (
    <>
      <div ref={log} className="friday-log" role="log">
        {!lines.length && !pending && !error && welcome}
        {lines.map((line, i) => (
          <p key={i} data-from={line.from}>
            {line.text}
          </p>
        ))}
        {pending && (
          <p className="motion-safe:animate-pulse">
            {lastRequest.current ? "Thinking…" : "Reading your selection…"}
          </p>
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
          : general ? "Chat only · No archive attached" : "Selected content and chat only"}
      </small>
      <form
        className="friday-question"
        onSubmit={(e) => {
          e.preventDefault();
          if (!pending && question.trim()) {
            expand();
            void ask(question.trim());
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
          readOnly={pending}
        />
        <button
          aria-label="Send message"
          disabled={pending || !question.trim()}
        >
          <ArrowUp size={17} />
        </button>
      </form>
    </>
  );
}
