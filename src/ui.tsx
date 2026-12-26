import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { codeOf, type ErrorCode, type Photo, type Priority } from "./api.ts";
import type { Words } from "./i18n.ts";
import { photoUrl } from "./photo.ts";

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
  return { ...(state.key === key ? state : { key, data: undefined, error: undefined }), reload };
}

export function Title({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => { ref.current?.focus(); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export const PriorityTag = ({ p, w }: { p: Priority; w: Words }) => <span className={`tag pr ${p}`}>{w[`pr_${p}`]}</span>;

export function PhotoPair({ photos, load, words }: { photos: Photo[] | null; load: (id: string) => Promise<string>; words: { before: string; after: string; wait: string; none: string } }) {
  const before = photos?.find((p) => p.kind === "before"), after = photos?.filter((p) => p.kind === "after").at(-1);
  return <div className="pair">
    <figure>{before ? <LoadedPhoto key={before.id} id={before.id} alt={words.before} load={load} /> : <div className="empty">{words.none}</div>}<figcaption>{words.before}</figcaption></figure>
    <figure>{after ? <LoadedPhoto key={after.id} id={after.id} alt={words.after} load={load} /> : <div className="empty">{words.wait}</div>}<figcaption>{words.after}</figcaption></figure>
  </div>;
}
function LoadedPhoto({ id, alt, load }: { id: string; alt: string; load: (id: string) => Promise<string> }) {
  const { data, error } = useLoad(() => load(id), id);
  return data ? <img src={photoUrl(data)} alt={alt} /> : <div className="empty">{error ? "✕" : "…"}</div>;
}
