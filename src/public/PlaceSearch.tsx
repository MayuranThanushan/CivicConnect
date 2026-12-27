import { useState, type FormEvent } from "react";
import type { Places } from "../api.ts";
import { Icon } from "../icons.tsx";
import { placeName, searchPlace, type Found, type Point } from "../places.ts";
import type { Page } from "./Site.tsx";

/** Finds a place by name. Towns we know appear while typing, also without a connection. Streets and landmarks come after pressing Search. */
export function PlaceSearch({ w, lang, places, onLook, onPin }: Page & { places: Places | null; onLook: (p: Point & { zoom: number }, name: string) => void; onPin: (p: Point, name: string) => void }) {
  const [text, setText] = useState(""), [found, setFound] = useState<Found[] | null>(null), [busy, setBusy] = useState(false), [problem, setProblem] = useState("");
  const word = text.trim().toLowerCase();
  const towns: Found[] = word.length < 2 || found ? [] : (places?.councils ?? []).filter((c) => c.kind !== "desk" && [c.name, c.name_si, c.name_ta].some((n) => n?.toLowerCase().startsWith(word))).slice(0, 4)
    .map((c) => ({ lat: c.lat, lng: c.lng, name: placeName(c, lang), more: placeName(places!.districts.find((d) => d.id === c.district) ?? c, lang), wide: true }));
  async function go(e: FormEvent) {
    e.preventDefault();
    if (word.length < 2 || busy) return;
    setBusy(true); setProblem("");
    try { const list = await searchPlace(text, lang); setFound(list); if (!list.length) setProblem(w.noPlaces); } catch { setProblem(w.offline); }
    setBusy(false);
  }
  function choose(f: Found) {
    setText(f.name); setFound([]); setProblem("");
    if (f.wide) onLook({ lat: f.lat, lng: f.lng, zoom: 15 }, f.name); else onPin({ lat: f.lat, lng: f.lng }, f.name);
  }
  const list = found ?? towns;
  return <form className="place-search" role="search" onSubmit={go}><div className="joined"><Icon name="search" /><input type="search" aria-label={w.findPlace} placeholder={w.findPlace} value={text} maxLength={80} enterKeyHint="search" autoComplete="off" onChange={(e) => { setText(e.target.value); setFound(null); setProblem(""); }} /><button disabled={busy}>{busy ? "…" : w.findGo}</button></div>
    <p className="small warn" role="status">{problem}</p>
    {list.length > 0 && <ul className="places-found">{list.map((f, i) => <li key={i}><button type="button" onClick={() => choose(f)}><Icon name="pin" /><span><b>{f.name}</b><span className="small mute">{f.more}</span></span></button></li>)}</ul>}</form>;
}
