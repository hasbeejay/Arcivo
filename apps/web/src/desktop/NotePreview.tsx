import Markdown from 'react-markdown';
import type { Root, RootContent } from 'mdast';

// Remove the task marker only from parsed list items, never from code samples.
function taskMarkers() {
  return (tree: Root) => {
    function visit(node: Root | RootContent) {
      if (node.type === 'listItem') {
        const first = node.children[0];
        const text = first?.type === 'paragraph' && first.children[0];
        if (text && text.type === 'text') text.value = text.value.replace(/^\[[ xX]\] +/, '');
      }
      if ('children' in node) node.children.forEach(visit);
    }
    visit(tree);
  };
}

export function NotePreview({
  body,
  onChange,
  disabled,
}: {
  body: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  return (
    <article className="note-preview min-h-0 flex-1 select-text overflow-auto px-6 py-4 text-sm leading-7">
      {!body.trim() && <p className="text-app-subtle">This page is blank. Switch to Write to begin.</p>}
      <Markdown
        skipHtml
        remarkPlugins={[taskMarkers]}
        components={{
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noreferrer">
              {children}
            </a>
          ),
          img: ({ alt }) => <span>{alt}</span>,
          li: ({ node, children }) => {
            const offset = node?.position?.start.offset;
            const task =
              offset === undefined
                ? null
                : /^([-+*]|\d+[.)]) +\[([ xX])\] +/.exec(body.slice(offset, offset + 64));
            if (!task || offset === undefined) return <li>{children}</li>;
            const done = task[2] !== ' ';
            const index = offset + task[0].indexOf('[') + 1;
            return (
              <li className="list-none relative">
                <input
                  type="checkbox"
                  disabled={disabled}
                  checked={done}
                  aria-label={`Task on line ${node?.position?.start.line}`}
                  className="absolute -left-5 top-2 accent-app-accent"
                  onChange={() =>
                    onChange(body.slice(0, index) + (done ? ' ' : 'x') + body.slice(index + 1))
                  }
                />
                <div className={done ? 'text-app-subtle line-through' : ''}>{children}</div>
              </li>
            );
          },
        }}>
        {body}
      </Markdown>
    </article>
  );
}
