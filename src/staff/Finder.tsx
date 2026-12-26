import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { staffRpc, type JobList } from "../api.ts";
import { Icon, Tile, type IconName } from "../icons.tsx";
import { useLoad } from "../ui.tsx";
import { status, w } from "./shared.tsx";

/** Ctrl+K: jump to a page, or to a complaint by its number or street. */
export function Finder({ pages, close }: { pages: [string, IconName, string][]; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), [text, setText] = useState(""), [search, setSearch] = useState(""), [at, setAt] = useState(0);
  useEffect(() => { box.current?.showModal(); }, []);
  useEffect(() => { const t = setTimeout(() => setSearch(text.trim()), 200); return () => clearTimeout(t); }, [text]);
  const { data } = useLoad(() => (search.length > 1 ? staffRpc<JobList>("list_issues", { p_view: "all", p_search: search, p_sort: "newest" }) : Promise.resolve(null)), search);
  const items = [...pages.filter(([, , n]) => n.toLowerCase().includes(text.trim().toLowerCase())).map(([to, icon, name]) => ({ to: `#/staff${to && `/${to}`}`, show: <><Icon name={icon} />{name}</> })),
    ...(data?.rows.slice(0, 8).map((j) => ({ to: `#/staff/c/${j.id}`, show: <><Tile c={j.category} small /><span>{w[j.category]}, {j.place}<br /><span className="small mute">{j.ref}</span></span><span className="push">{status(j)}</span></> })) ?? [])];
  const here = Math.min(at, items.length - 1);
  const open = (to: string) => { location.hash = to; close(); };
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowDown") { e.preventDefault(); setAt(Math.min(items.length - 1, here + 1)); }
    if (e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, here - 1)); }
    if (e.key === "Enter" && items[here]) { e.preventDefault(); open(items[here].to); }
  }
  return <dialog ref={box} className="finder-box" aria-label="Find" onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
    <div className="search"><Icon name="search" /><input autoFocus role="combobox" aria-expanded="true" aria-controls="found" aria-activedescendant={items[here] ? `found-${here}` : undefined} aria-label="Find a complaint or page" placeholder="Number, street or page" value={text} onKeyDown={key} onChange={(e) => { setText(e.target.value); setAt(0); }} /></div>
    <ul id="found" role="listbox">{items.map((x, i) => <li key={x.to} role="presentation"><button id={`found-${i}`} role="option" tabIndex={-1} aria-selected={i === here} onPointerMove={() => setAt(i)} onClick={() => open(x.to)}>{x.show}</button></li>)}
      {items.length === 0 && <li className="blank">{search === text.trim() && data ? "Nothing found." : w.wait}</li>}</ul></dialog>;
}
