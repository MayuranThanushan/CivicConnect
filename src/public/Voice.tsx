import { useEffect, useRef, useState } from "react";
import { codeOf, rpc, type Sound } from "../api.ts";
import { Icon } from "../icons.tsx";
import { more } from "../more-words.ts";
import { toast, useLoad } from "../ui.tsx";
import type { Page } from "./Site.tsx";

const LONGEST = 60, MOST = 560_000;
const bytes = (data: string) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
const text = (b: Blob) => new Promise<string>((done, fail) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1] ?? ""); r.onerror = fail; r.readAsDataURL(b); });

export function Player({ sound, label }: { sound: Sound; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => { const u = URL.createObjectURL(new Blob([bytes(sound.data)], { type: sound.type })); setUrl(u); return () => URL.revokeObjectURL(u); }, [sound]);
  return url ? <audio className="player" controls preload="metadata" src={url} aria-label={label} /> : null;
}

/** Records one short message. Nothing is sent from here: the page that shows this decides when. */
export default function Voice({ lang, value, set, children }: Pick<Page, "lang"> & { value: Sound | null; set: (s: Sound | null) => void; children?: React.ReactNode }) {
  const m = more[lang], [left, setLeft] = useState(0), [problem, setProblem] = useState(""), [asking, setAsking] = useState(false), rec = useRef<MediaRecorder | null>(null), gone = useRef(false);
  // Leaving the page must also turn the microphone off.
  useEffect(() => { gone.current = false; return () => { gone.current = true; if (rec.current?.state === "recording") rec.current.stop(); }; }, []);
  useEffect(() => { if (!left) return; const t = setTimeout(() => { if (left === 1) rec.current?.stop(); else setLeft(left - 1); }, 1000); return () => clearTimeout(t); }, [left]);
  async function start() {
    setProblem(""); setAsking(true);
    let mic: MediaStream;
    try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { setAsking(false); return setProblem((e as Error).name === "NotAllowedError" ? m.voice_off : m.voice_none); }
    const off = () => mic.getTracks().forEach((t) => t.stop());
    setAsking(false);
    if (gone.current) return off();
    const type = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t)), parts: Blob[] = [], from = Date.now();
    const r = rec.current = new MediaRecorder(mic, { mimeType: type, audioBitsPerSecond: 24_000 });
    // Some phones ignore the asked quality. Then the size ends it before the minute does.
    r.ondataavailable = (e) => { parts.push(e.data); if (parts.reduce((n, p) => n + p.size, 0) > MOST && r.state === "recording") r.stop(); };
    r.onstop = () => {
      off(); setLeft(0);
      if (gone.current) return;
      if (Date.now() - from < 1200) return setProblem(m.voice_short);
      const kind = r.mimeType.split(";")[0]!;
      void text(new Blob(parts, { type: kind })).then((data) => { if (!gone.current) set({ type: kind, data }); }, () => setProblem(m.voice_none));
    };
    r.start(1000); setLeft(LONGEST);
  }
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) return null;
  return <div className={`voice${left ? " on" : ""}`} role="group" aria-label={m.voice_t}><Icon name="mic" /><div>
    {value ? <><b>{m.voice_yours}</b><Player sound={value} label={m.voice_yours} /><div className="row">{children}<button type="button" className="alt" onClick={() => set(null)}><Icon name="garbage_missed" />{m.voice_drop}</button></div></>
      : left ? <><b className="nums">{m.voice_on.replace("{0}", String(left))}</b><button type="button" onClick={() => rec.current?.stop()}>{m.voice_stop}</button></>
      : <><b>{m.voice_t}</b><p>{m.voice_p}</p><button type="button" disabled={asking} onClick={start}>{m.voice_go}</button></>}
    {problem && <p className="wrong" role="alert">{problem}</p>}</div></div>;
}

/** On the page of a report: hear it again, or add one while the job is open. */
export function MyVoice({ w, lang, token, spoken, reload }: Page & { token: string; spoken: boolean; reload: () => Promise<void> }) {
  const m = more[lang], { data } = useLoad(() => (spoken ? rpc<Sound | null>("report_voice", { p_token: token }) : Promise.resolve(null)), String(spoken)), [mine, setMine] = useState<Sound | null>(null), [busy, setBusy] = useState(false);
  async function send() {
    setBusy(true);
    try { await rpc("add_voice", { p_token: token, p_audio: mine!.data }); toast(w.e_voice_added); await reload(); } catch (e) { toast(w[codeOf(e)]); }
    setBusy(false);
  }
  if (spoken) return data ? <div className="voice"><Icon name="mic" /><div><b>{m.voice_yours}</b><Player sound={data} label={m.voice_yours} /></div></div> : null;
  return <Voice lang={lang} value={mine} set={setMine}><button type="button" disabled={busy} onClick={send}>{m.voice_send}</button></Voice>;
}
