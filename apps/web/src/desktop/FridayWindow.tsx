import { SymbolIcon } from './SymbolIcon';
import { useMemo, useRef, useState } from 'react';
import { Bookmark, Folder, Layers, MessageCircle, Plus, Search, StickyNote, X } from 'lucide-react';
import type { WorkspaceCollection, WorkspaceFolder, WorkspaceResource } from '../data/workspace';
import type { WorkspaceNote } from '../lib/notes';
import { AppIcon } from './AppIcon';
import { Conversation, type Line, type Target } from './Friday';
import './friday-window.css';

const kinds = {
  note: { label: 'Notes', icon: StickyNote },
  save: { label: 'Saves', icon: Bookmark },
  folder: { label: 'Folders', icon: Folder },
  collection: { label: 'Collections', icon: Layers },
};

interface Props {
  resources: WorkspaceResource[];
  notes: WorkspaceNote[];
  folders: WorkspaceFolder[];
  collections: WorkspaceCollection[];
  flush: () => Promise<boolean>;
}

export function FridayWindow({ resources, notes, folders, collections, flush }: Props) {
  const [kind, setKind] = useState<Target['type']>('note');
  const [query, setQuery] = useState('');
  const [source, setSource] = useState<Target>();
  const [picker, setPicker] = useState(false);
  const [revision, setRevision] = useState(0);
  const histories = useRef(new Map<string, Line[]>());
  const key = source ? source.type + ':' + source.id : 'chat';
  const Icon = kinds[kind].icon;
  const results = useMemo(() => {
    const rows = { save: resources, note: notes, folder: folders, collection: collections }[kind];
    const term = query.trim().toLowerCase();
    return rows.map(item => ({
      id: item.id, type: kind, title: ('name' in item ? item.name : item.title) || 'Untitled note',
    })).filter(item => item.title.toLowerCase().includes(term));
  }, [resources, notes, folders, collections, query, kind]);

  function select(item?: Target) {
    setSource(item);
    setPicker(false);
    setQuery('');
  }

  return (
    <div className="friday-app">
      <aside className={picker ? 'show-picker' : ''}>
        <div className="flex items-center justify-between">
          <strong>Chat with a source</strong>
          <button className="source-toggle" aria-label="Close sources" onClick={() => setPicker(false)}><X size={16}/></button>
        </div>
        <small>Select an item to share it with Gemini and get a summary.</small>
        <div className="source-kinds">
          {(Object.keys(kinds) as Target['type'][]).map(type => {
            const TypeIcon = kinds[type].icon;
            return <button key={type} aria-pressed={kind === type} onClick={() => {setKind(type);setQuery('');}}>
              <SymbolIcon icon={TypeIcon} size={17} />{kinds[type].label}
            </button>;
          })}
        </div>
        <label className="source-search"><Search size={15}/>
          <input aria-label="Search sources" value={query} onChange={e => setQuery(e.target.value)}
            placeholder={'Search ' + kinds[kind].label.toLowerCase()}/>
        </label>
        <div className="source-list">
          {results.map(item => <button key={item.id} title={item.title}
            aria-pressed={source?.type === kind && source.id === item.id} onClick={() => select(item)}>
            <SymbolIcon icon={Icon} size={17} /><span className="truncate">{item.title}</span>
          </button>)}
          {!results.length && <small>{query ? 'No matches' : 'No ' + kinds[kind].label.toLowerCase() + ' yet'}</small>}
        </div>
        <button className="source-chat" onClick={() => select()}><MessageCircle size={15}/>General chat</button>
      </aside>
      <section className="friday-thread">
        <div className="friday-bar">
          <button className="source-toggle" onClick={() => setPicker(true)}>Sources</button>
          <strong className="truncate" key={key}>{source?.title ?? 'General chat'}</strong>
          <button className="shrink-0" onClick={() => {
            histories.current.delete('chat');
            select();
            setRevision(n => n + 1);
          }}><Plus size={15}/>New chat</button>
        </div>
        <Conversation key={key + ':' + revision}
          scope={source ? {type:source.type,id:source.id} : {type:'chat'}}
          flush={flush} expand={() => {}} previous={histories.current.get(key)}
          remember={lines => histories.current.set(key,lines)}
          welcome={<div className="friday-welcome">
            <div className="friday-orbit" aria-hidden="true"><i/><i/><AppIcon name="friday" size={66}/></div>
            <h2>Hi, I’m FRIDAY.</h2>
            <p>Ask me anything, or choose a source to explore your archive.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => {setKind('note');setQuery('');setPicker(true);}}><StickyNote size={15}/>Summarize a note</button>
              <button onClick={() => {setKind('folder');setQuery('');setPicker(true);}}><Folder size={15}/>Explore a folder</button>
            </div>
          </div>}
        />
      </section>
    </div>
  );
}
