import { watchLabels } from '../data/workspace';
import { useMemo, useState } from "react";
import {
  kindMeta,
  type WorkspaceResource,
  type WorkspaceTag,
  type WorkspaceFolder,
  type WorkspaceCollection,
} from "../data/workspace";
import {
  matchesRules,
  type Rules,
} from "../../../api/src/modules/collections/rules";
import type { WorkspaceNote } from "../lib/notes";
import { apiErrorMessage } from "../lib/api";
import { Panel } from "./Friday";

export function matchingIds(
  rules: Rules,
  resources: WorkspaceResource[],
  tags: WorkspaceTag[],
) {
  const ids = new Map(tags.map((t) => [t.name, t.id]));
  return resources
    .filter((r) =>
      matchesRules(rules, {
        ...r,
        annotated: !!r.note,
        tagIds: r.tags.map((name) => ids.get(name) ?? ""),
      }),
    )
    .map((r) => r.id);
}

export function RuleEditor({
  initial,
  folders,
  tags,
  resources,
  close,
  save,
}: {
  initial: { collection?: WorkspaceCollection; folderId?: string };
  folders: WorkspaceFolder[];
  tags: WorkspaceTag[];
  resources: WorkspaceResource[];
  close: () => void;
  save: (name: string, rules: Rules) => Promise<void>;
}) {
  const [name, setName] = useState(initial.collection?.name ?? "");
  const [rules, setRules] = useState<Rules>(
    initial.collection?.rules ?? { folderId: initial.folderId },
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const valid = Object.values(rules).some(Boolean);
  const count = valid ? matchingIds(rules, resources, tags).length : 0;
  return (
    <Panel
      title={
        initial.collection ? "Edit smart collection" : "New smart collection"
      }
      close={close}
    >
      <form
        className="rule-editor"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim() || !valid || busy) return;
          setBusy(true);
          try {
            await save(name.trim(), rules);
            close();
          } catch (err) {
            setError(apiErrorMessage(err));
            setBusy(false);
          }
        }}
      >
        <input
          required
          aria-label="Smart collection name"
          maxLength={60}
          placeholder="Collection name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <p>
          Include saves matching all selected rules. Membership updates
          automatically.
        </p>
        {(
          [
            ["folderId", "Folder", folders],
            ["tagId", "Tag", tags],
            ["watchStatus", "Viewing", Object.entries(watchLabels).map(([id,name]) => ({id,name}))],
            [
              "kind",
              "Type",
              Object.entries(kindMeta).map(([id, m]) => ({
                id,
                name: m.label,
              })),
            ],
          ] as const
        ).map(([key, label, options]) => (
          <label key={key}>
            {label}
            <select
              value={rules[key] ?? ""}
              onChange={(e) =>
                setRules({ ...rules, [key]: e.target.value || undefined })
              }
            >
              <option value="">Any</option>
              {rules[key] && !options.some((o) => o.id === rules[key]) && (
                <option value={rules[key]}>Deleted · choose another</option>
              )}
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Domain
          <input
            placeholder="example.com"
            maxLength={253}
            value={rules.domain ?? ""}
            onChange={(e) =>
              setRules({
                ...rules,
                domain: e.target.value.trim().toLowerCase() || undefined,
              })
            }
          />
        </label>
        <div className="flex gap-4">
          {(["liked", "annotated"] as const).map((key) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={!!rules[key]}
                onChange={(e) =>
                  setRules({ ...rules, [key]: e.target.checked || undefined })
                }
              />
              {key === "liked" ? "Liked" : "Has notes"}
            </label>
          ))}
        </div>
        {error && <p role="alert">{error}</p>}
        <button
          className="tool-primary"
          disabled={!valid || !name.trim() || busy}
        >
          {busy
            ? "Saving…"
            : (initial.collection ? "Update" : "Create") +
              " · " +
              count +
              " matching saves"}
        </button>
      </form>
    </Panel>
  );
}

type Vertex = {
  key: string;
  id: string;
  kind: "Tag" | "Note" | "Save";
  label: string;
  links: Set<string>;
};
export function buildGraph(
  resources: WorkspaceResource[],
  notes: WorkspaceNote[],
  tags: WorkspaceTag[],
) {
  const nodes = new Map<string, Vertex>();
  function add(kind: Vertex["kind"], id: string, label: string) {
    const key = kind + id;
    if (!nodes.has(key))
      nodes.set(key, { key, kind, id, label, links: new Set() });
    return nodes.get(key)!;
  }
  function join(a: Vertex, b?: Vertex) {
    if (b) {
      a.links.add(b.key);
      b.links.add(a.key);
    }
  }
  for (const tag of tags) add("Tag", tag.name.toLowerCase(), tag.name);
  for (const item of resources) {
    const save = add("Save", item.id, item.title);
    for (const tag of item.tags) join(save, add("Tag", tag.toLowerCase(), tag));
  }
  for (const note of notes) {
    const vertex = add("Note", note.id, note.title || "Untitled note");
    if (note.resourceId) join(vertex, nodes.get("Save" + note.resourceId));
    for (const match of note.contentMarkdown.matchAll(
      /(?:^|\s)#([\p{L}\p{N}_-]+)/gu,
    )) {
      join(vertex, nodes.get("Tag" + match[1].toLowerCase()));
    }
  }
  return [...nodes.values()].sort((a, b) => b.links.size - a.links.size);
}

export function KnowledgeGraph({
  resources,
  notes,
  tags,
  close,
  open,
}: {
  resources: WorkspaceResource[];
  notes: WorkspaceNote[];
  tags: WorkspaceTag[];
  close: () => void;
  open: (kind: "Note" | "Save", id: string) => void;
}) {
  const nodes = useMemo(
    () => buildGraph(resources, notes, tags),
    [resources, notes, tags],
  );
  const [key, setKey] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const center = nodes.find((n) => n.key === key) ?? nodes[0];
  const adjacent = nodes.filter((n) => center?.links.has(n.key));
  const shown = adjacent.slice(page * 8, page * 8 + 8);
  const choose = (n: Vertex) => {
    setKey(n.key);
    setPage(0);
    setSearch("");
  };
  return (
    <Panel title="Knowledge graph" close={close} style="graph-panel">
      <input
        type="search"
        placeholder="Find a save, note or tag…"
        aria-label="Search graph"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {search && (
        <div className="graph-results">
          {nodes
            .filter((n) => n.label.toLowerCase().includes(search.toLowerCase()))
            .map((n) => (
              <button key={n.key} onClick={() => choose(n)}>
                {n.kind} · {n.label}
              </button>
            ))}
        </div>
      )}
      {center ? (
        <>
          <div className="graph-sky">
            <svg aria-hidden="true" width="100%" height="100%">
              {shown.map((n, i) => (
                <line
                  key={n.key}
                  x1="50%"
                  y1="50%"
                  stroke="currentColor"
                  strokeDasharray="4 3"
                  x2={
                    50 + 34 * Math.sin((2 * Math.PI * i) / shown.length) + "%"
                  }
                  y2={
                    50 - 38 * Math.cos((2 * Math.PI * i) / shown.length) + "%"
                  }
                />
              ))}
            </svg>
            {[center, ...shown].map((n, i) => {
              const angle = (2 * Math.PI * (i - 1)) / shown.length;
              return (
                <button
                  key={n.key}
                  title={n.label}
                  data-kind={n.kind}
                  aria-pressed={!i}
                  onClick={() => choose(n)}
                  style={{
                    left: i ? 50 + 34 * Math.sin(angle) + "%" : "50%",
                    top: i ? 50 - 38 * Math.cos(angle) + "%" : "50%",
                  }}
                >
                  <small>{n.kind}</small>
                  <span className="block truncate">{n.label}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <strong className="min-w-0 flex-1 truncate">{center.label}</strong>
            {adjacent.length} connections
            {adjacent.length > 8 && (
              <button
                onClick={() =>
                  setPage((page + 1) % Math.ceil(adjacent.length / 8))
                }
              >
                Next links →
              </button>
            )}
            {center.kind !== "Tag" && (
              <button
                className="tool-primary"
                onClick={() => {
                  if (center.kind !== "Tag") {
                    close();
                    open(center.kind, center.id);
                  }
                }}
              >
                Open {center.kind.toLowerCase()}
              </button>
            )}
          </div>
          <small>
            Choose a connected node to explore. Link notes to saves or use an
            existing #tag in a note.
          </small>
        </>
      ) : (
        <p>Create a note or save a link to start exploring.</p>
      )}
    </Panel>
  );
}
