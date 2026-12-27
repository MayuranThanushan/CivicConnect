import { Component, useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { codeOf, staffRpc, type Alerts, type ErrorCode, type Photo, type Priority } from "./api.ts";
import type { Language, Words } from "./i18n.ts";
import { Icon, Tile, type IconName } from "./icons.tsx";
import { photoUrl } from "./photo.ts";
import { connectPhone } from "./push.ts";

/** Loads data, and ignores answers that arrive after the page has moved on. */
export function useLoad<T>(load: () => Promise<T>, key: string) {
  const [state, setState] = useState<{ key: string; data?: T; error?: ErrorCode }>({ key });
  const latest = useRef(0), loader = useRef(load);
  loader.current = load;
  const reload = useCallback(async () => {
    const turn = ++latest.current;
    try { const data = await loader.current(); if (turn === latest.current) setState({ key, data }); }
    catch (e) { if (turn === latest.current) setState((s) => ({ key, data: s.key === key ? s.data : undefined, error: codeOf(e) })); }
  }, [key]);
  useEffect(() => { void reload(); return () => { latest.current++; }; }, [reload]);
  const lost = state.error === "offline";
  useEffect(() => { if (!lost) return; const go = () => { void reload(); }; addEventListener("online", go); return () => removeEventListener("online", go); }, [lost, reload]);
  return { ...(state.key === key ? state : { key, data: undefined, error: undefined }), reload };
}

/** Loads again every minute, on every page change, and when the person comes back to this tab. */
export function useFresh(reload: () => void) {
  useEffect(() => {
    const look = () => { if (document.visibilityState === "visible") reload(); }, timer = setInterval(look, 60_000);
    addEventListener("hashchange", look); document.addEventListener("visibilitychange", look);
    return () => { clearInterval(timer); removeEventListener("hashchange", look); document.removeEventListener("visibilitychange", look); };
  }, [reload]);
}

const locale = { en: "en-GB", si: "si-LK", ta: "ta-LK" };
export const dateIn = (lang: Language) => (iso: string, time = false) =>
  new Intl.DateTimeFormat(locale[lang], { timeZone: "Asia/Colombo", dateStyle: "medium", ...(time ? { timeStyle: "short" } : {}) }).format(new Date(iso));
export const dayIn = (lang: Language) => (iso: string) => new Intl.DateTimeFormat(locale[lang], { timeZone: "Asia/Colombo", day: "numeric", month: "short" }).format(new Date(iso));
/** "3 days ago", "in 2 hours". */
export const agoIn = (lang: Language) => (iso: string) => {
  const min = (Date.parse(iso) - Date.now()) / 60_000, f = new Intl.RelativeTimeFormat(locale[lang], { numeric: "auto" }), size = Math.abs(min);
  return size < 60 ? f.format(Math.round(min), "minute") : size < 1440 ? f.format(Math.round(min / 60), "hour") : f.format(Math.round(min / 1440), "day");
};

export function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  // The browser tab and screen readers say which page this is.
  useEffect(() => { document.title = `${(ref.current?.querySelector(".hidden") ?? ref.current)?.textContent} · CivicConnect`; });
  useEffect(() => { ref.current?.focus({ preventScroll: true }); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}
/** For keyboards and screen readers: jumps over the menu. */
export const Skip = ({ label }: { label: string }) => <button className="skip" onClick={() => { const m = document.querySelector("main"); if (m) { m.tabIndex = -1; m.focus(); } }}>{label}</button>;
const online = (f: () => void) => { addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; };
/** Says so while the phone has no connection. */
export function Offline({ text }: { text: string }) { const on = useSyncExternalStore(online, () => navigator.onLine); return <p className="offline" role="status">{!on && text}</p>; }
/** If a part of the page fails to load, the rest stays and this offers to try again. */
export class Safe extends Component<{ w: Words; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { const { w, children } = this.props; return this.state.failed ? <div className="broken" role="alert"><p>{w.notLoaded}</p><button type="button" onClick={() => location.reload()}>{w.retry}</button></div> : children; }
}
export const Skeleton = ({ label, rows = 3 }: { label: string; rows?: number }) => <div className="skel" role="status"><span className="hidden">{label}</span>{Array.from({ length: rows }, (_, i) => <i key={i} />)}</div>;
export const Blank = ({ icon, children }: { icon: IconName; children: ReactNode }) => <div className="blank"><Icon name={icon} />{children}</div>;
/** Small bars like a signal sign, so priority does not depend on colour. */
export const PriorityTag = ({ p, w }: { p: Priority; w: Words }) => <span className={`tag pr ${p}`}>{p !== "urgent" && <svg className="bars3" viewBox="0 0 15 13" aria-hidden="true">{[0, 1, 2].map((i) => <rect key={i} x={i * 5.5} y={9 - i * 4} width="4" height={4 + i * 4} rx="1" fill="currentColor" opacity={i < { high: 3, normal: 2, low: 1 }[p] ? 1 : 0.25} />)}</svg>}{w[`pr_${p}`]}</span>;

/** Short messages that stay while the page changes. */
let shown: { id: number; text: string }[] = [];
const listeners = new Set<() => void>(), tell = () => listeners.forEach((f) => f());
export function toast(text: string) {
  const id = Date.now() + Math.random();
  shown = [...shown, { id, text }]; tell();
  setTimeout(() => { shown = shown.filter((t) => t.id !== id); tell(); }, 7000);
}
export function Toasts() {
  const list = useSyncExternalStore((f) => { listeners.add(f); return () => { listeners.delete(f); }; }, () => shown);
  return <ul className="toasts" role="status">{list.map((t) => <li key={t.id}>{t.text}</li>)}</ul>;
}

const THEME = "civicconnect.theme";
export function applyTheme() {
  let saved: string | null = null;
  try { saved = localStorage.getItem(THEME); } catch { /* private mode */ }
  document.documentElement.dataset.theme = saved ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
export function ThemeButton({ label }: { label: string }) {
  const [dark, setDark] = useState(document.documentElement.dataset.theme === "dark");
  return <button className="round" aria-label={label} aria-pressed={dark} onClick={() => { const next = dark ? "light" : "dark"; document.documentElement.dataset.theme = next; try { localStorage.setItem(THEME, next); } catch { /* private mode */ } setDark(!dark); }}><Icon name={dark ? "sun" : "moon"} /></button>;
}

/** A button that opens a small panel. Closes on Escape, a click elsewhere, or a new page. */
export function Pop({ label, button, className = "round", panel = "", up, onOpen, children }: { label: string; button: ReactNode; className?: string; panel?: string; up?: boolean; onOpen?: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(false), box = useRef<HTMLDivElement>(null), opener = useRef<HTMLButtonElement>(null), id = useId();
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); opener.current?.focus(); } }, moved = () => setOpen(false);
    addEventListener("pointerdown", away); addEventListener("keydown", key); addEventListener("hashchange", moved);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", key); removeEventListener("hashchange", moved); };
  }, [open]);
  return <div className="pop" ref={box}><button ref={opener} type="button" className={className} aria-label={label || undefined} aria-expanded={open} aria-controls={id} onClick={() => { if (!open) onOpen?.(); setOpen(!open); }}>{button}</button>
    {open && <div className={`pop-in ${panel}${up ? " up" : ""}`} id={id}>{children}</div>}</div>;
}

/** Checks for news once a minute while the page is on screen. */
export function AlertsBell({ staff, w, lang }: { staff: boolean; w: Words; lang: Language }) {
  const { data, reload } = useLoad(() => staffRpc<Alerts>("my_alerts", { p_staff: staff }), String(staff)), [seen, setSeen] = useState(false), ago = agoIn(lang);
  const look = useCallback(() => { setSeen(false); void reload(); }, [reload]), [may, setMay] = useState(() => (!staff && "Notification" in window ? Notification.permission : "denied"));
  useFresh(look);
  // With permission it also looks while the page is behind others, and tells the phone.
  useEffect(() => { if (may !== "granted") return; const timer = setInterval(() => { if (document.hidden) look(); }, 120_000); return () => clearInterval(timer); }, [may, look]);
  useEffect(() => { if (may === "granted" && data) tellPhone(data.rows, w); }, [may, data, w]);
  useEffect(() => { if (may === "granted") void connectPhone(w).catch(() => { /* an extra */ }); }, [may, w]);
  const unread = seen ? 0 : data?.unread ?? 0;
  return <Pop label={unread ? `${unread > 99 ? "99+" : unread}, ${w.alerts}` : w.alerts} panel="alerts" button={<><Icon name="bell" />{unread > 0 && <span className="badge">{unread > 99 ? "99+" : unread}</span>}</>} onOpen={() => { setSeen(true); if (data?.unread) void staffRpc("read_alerts", { p_staff: staff }).catch(() => {}); }}>
    <div className="top-line"><b>{w.alerts}</b></div>{!data?.rows.length ? <Blank icon="bell">{w.noAlerts}</Blank> : <ul>{data.rows.map((a, i) => <li key={i}><a className={a.unread ? "new" : ""} href={goes(a, staff)}>{a.category ? <Tile c={a.category} small /> : <span className="tile sm"><Icon name={a.kind === "notice" ? "notice" : "talk"} /></span>}<span><b>{staff && a.kind === "message" ? w.msgCitizen : w[`e_${a.kind}`]}</b><br /><span className="small mute">{a.category ? `${w[a.category]} · ${a.ref}` : a.kind === "notice" ? a.note : w[`ask_${a.note as "idea"}`]} · {ago(a.at)}</span></span></a></li>)}</ul>}
    {may === "default" && <div className="ask-me"><button className="alt wide" onClick={() => void Notification.requestPermission().then(setMay)}><Icon name="bell" />{w.notifyOn}</button><p className="small mute">{w.notifyHelp}</p></div>}</Pop>;
}
type Alert = Alerts["rows"][number];
const goes = (a: Alert, staff: boolean) => a.kind === "note_new" ? "#/staff/notes" : a.kind === "note_reply" ? "#/ask" : a.kind === "notice" ? "#/news" : a.kind.startsWith("area_") ? `#/track/${a.ref}` : staff ? `#/staff/c/${a.id}` : `#/t/${a.ref}`;
const TOLD = "civicconnect.told";
/** One note on the phone for the newest alert it has not been told about, and only while the page is out of sight. */
function tellPhone(rows: Alert[], w: Words) {
  const [a] = rows;
  if (!a?.unread || !document.hidden) return;
  try { if ((localStorage.getItem(TOLD) ?? "") >= a.at) return; localStorage.setItem(TOLD, a.at); } catch { return; }
  const options = { body: a.category ? `${w[a.category]} · ${a.ref}` : a.note ?? "", tag: "civicconnect", icon: "/icon.svg", data: goes(a, false) }, title = w[`e_${a.kind}`];
  void navigator.serviceWorker?.getRegistration().then((r) => { if (r) void r.showNotification(title, options); else new Notification(title, options); }).catch(() => { /* an extra */ });
}

/** Photos open large when pressed. */
export function PhotoPair({ photos, load, words, veil }: { photos: Photo[] | null; load: (id: string) => Promise<string>; veil?: string; words: { before: string; after: string; wait: string; none: string; close: string } }) {
  const before = photos?.filter((p) => p.kind === "before") ?? [], after = photos?.filter((p) => p.kind === "after").at(-1);
  return <><div className="shots">
    <figure>{before[0] ? <LoadedPhoto key={before[0].id} id={before[0].id} alt={words.before} load={load} close={words.close} veil={veil} /> : <div className="empty">{words.none}</div>}<figcaption>{words.before}</figcaption></figure>
    <figure>{after ? <LoadedPhoto key={after.id} id={after.id} alt={words.after} load={load} close={words.close} /> : <div className="empty">{words.wait}</div>}<figcaption>{words.after}</figcaption></figure>
  </div>{before.length > 1 && <div className="thumbs">{before.slice(1).map((p, i) => <LoadedPhoto key={p.id} id={p.id} alt={`${words.before} ${i + 2}`} load={load} close={words.close} veil={veil} />)}</div>}</>;
}
function LoadedPhoto({ id, alt, load, close, veil }: { id: string; alt: string; load: (id: string) => Promise<string>; close: string; veil?: string }) {
  const { data, error } = useLoad(() => load(id), id), big = useRef<HTMLDialogElement>(null), [open, setOpen] = useState(!veil);
  if (!data) return <div className="empty">{error ? <Icon name="x" /> : "…"}</div>;
  // Nobody has checked this photo yet, so it stays blurred until someone chooses to look.
  if (!open) return <button type="button" className="shot veiled" onClick={() => setOpen(true)}><img src={photoUrl(data)} alt="" /><span><Icon name="eye" />{veil}</span></button>;
  return <><button type="button" className="shot" onClick={() => big.current?.showModal()}><img src={photoUrl(data)} alt={alt} /></button>
    <dialog className="light" ref={big} onClick={(e) => { if (e.target === big.current) big.current.close(); }}><img src={photoUrl(data)} alt="" /><button type="button" className="alt" onClick={() => big.current?.close()}><Icon name="x" />{close}</button></dialog></>;
}
