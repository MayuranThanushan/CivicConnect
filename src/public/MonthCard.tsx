import { useEffect, useRef, useState } from "react";
import { rpc, type Month } from "../api.ts";
import { Icon } from "../icons.tsx";
import { more } from "../more-words.ts";
import { Skeleton, useLoad } from "../ui.tsx";
import { share as part } from "./rank.ts";
import type { Page } from "./Site.tsx";

const W = 1080, H = 1350, INK = "#17181a", PIN = "#f86308", FACE = 'Anek, "Nirmala UI", sans-serif';
type Say = { name: string; month: string; host: string; w: Page["w"]; m: (typeof more)["en"] };

/** One month of one council, drawn like the name boards of the site. 1080 by 1350 fits WhatsApp, Facebook and Instagram. */
function paint(c: CanvasRenderingContext2D, d: Month, s: Say) {
  const font = (size: number, bold = 800) => { c.font = `${bold} ${size}px ${FACE}`; };
  /** Writes one line, smaller if it would not fit. */
  const line = (t: string, x: number, y: number, size: number, room: number, bold = 800) => { do font(size, bold); while (c.measureText(t).width > room && (size -= 2) > 18); c.fillText(t, x, y); };
  const box = (x: number, y: number, w: number, h: number, r: number, fill: string) => { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); };
  c.textBaseline = "alphabetic";
  c.fillStyle = PIN; c.fillRect(0, 0, W, H);
  box(60, 60, 960, 270, 24, "#fff"); c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.roundRect(80, 80, 920, 230, 12); c.stroke();
  c.fillStyle = INK; c.textAlign = "left"; line("CivicConnect", 116, 134, 34, 380, 700); c.textAlign = "right"; line(s.month, 964, 134, 34, 460, 700);
  c.fillRect(80, 156, 920, 5); c.textAlign = "center"; line(s.name, W / 2, 256, 78, 840);
  c.textAlign = "left"; c.fillStyle = "#fff"; line(String(d.fixed), 60, 620, 330, 960); c.fillStyle = INK; line(s.m.card_fixed, 66, 706, 68, 940);
  const facts = [[d.received, s.m.card_in], [part(d.on_time, d.fixed), s.m.card_time], [d.days ?? "–", s.m.card_days], ...(d.thanks ? [[d.thanks, s.m.card_thanks]] : [])] as [string | number, string][], wide = 960 / facts.length;
  c.fillRect(60, 748, 960, 6);
  facts.forEach(([n, t], i) => { const x = 60 + i * wide; c.fillStyle = INK; line(String(n), x, 846, 84, wide - 24); line(t, x, 890, 32, wide - 24, 600); });
  if (d.top.length) {
    c.fillStyle = INK; line(s.m.card_top, 60, 972, 36, 900, 700);
    d.top.forEach((x, i) => { const y = 992 + i * 70; box(60, y, 960, 60, 30, "#ffffff"); c.fillStyle = INK; line(s.w[x.id], 90, y + 42, 34, 760, 700); c.textAlign = "right"; line(String(x.n), 990, y + 43, 38, 90); c.textAlign = "left"; });
  }
  c.fillStyle = "#2b2d30"; c.fillRect(0, 1230, W, 120); c.fillStyle = "#fff"; c.fillRect(0, 1230, W, 6);
  c.fillStyle = "#ffc62e"; for (let x = 0; x < W; x += 104) c.fillRect(x, 1254, 54, 6);
  c.fillStyle = "#fff"; c.textAlign = "center"; line(s.host, W / 2, 1320, 38, 960, 700);
}

export default function MonthCard({ w, lang, council, name }: Page & { council: string; name: string }) {
  const m = more[lang], [back, setBack] = useState(1), canvas = useRef<HTMLCanvasElement>(null), [drawn, setDrawn] = useState(false);
  const { data: d, error, reload } = useLoad(() => rpc<Month>("council_month", { p_council: council, p_back: back }), `${council} ${back}`);
  const month = d ? new Intl.DateTimeFormat({ en: "en-GB", si: "si-LK", ta: "ta-LK" }[lang], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${d.month}-15`)) : "", empty = d && !d.received && !d.fixed;
  useEffect(() => {
    if (!d || empty) return;
    let on = true;
    setDrawn(false);
    const say = { name, month, host: location.host, w, m };
    // A canvas does not wait for fonts by itself.
    void Promise.all([600, 700, 800].map((b) => document.fonts.load(`${b} 40px Anek`, `${name}${month}${m.card_fixed}1a`))).catch(() => {}).then(() => { const c = canvas.current?.getContext("2d"); if (on && c) { paint(c, d, say); setDrawn(true); } });
    return () => { on = false; };
  }, [d, empty, name, month, w, m]);
  const file = () => new Promise<File>((done, fail) => canvas.current!.toBlob((b) => (b ? done(new File([b], `civicconnect-${council}-${d!.month}.png`, { type: "image/png" })) : fail(new Error("picture"))), "image/png"));
  const can = typeof navigator.canShare === "function" && navigator.canShare({ files: [new File([""], "a.png", { type: "image/png" })] });
  async function save() { const f = await file(), url = URL.createObjectURL(f); Object.assign(document.createElement("a"), { href: url, download: f.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); }
  // Closing the phone's share panel is not a fault.
  async function send() { await navigator.share({ files: [await file()], text: `${name}: ${location.origin}${location.pathname}#/results/${council}` }).catch(() => {}); }
  return <section className="card month"><div><h2>{m.card_t}</h2><p className="mute">{m.card_p}</p>
    <div className="seg" role="group" aria-label={m.card_t}>{([[1, m.card_last], [0, m.card_now]] as const).map(([n, t]) => <button key={n} aria-pressed={back === n} onClick={() => setBack(n)}>{t}</button>)}</div>
    {error && <p className="err after" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
    {empty && <p className="after" role="status">{m.card_none}</p>}
    {d && !empty && <div className="row after">{can && <button className="go bigger" disabled={!drawn} onClick={send}><Icon name="share" />{w.share}</button>}<button className={can ? "alt bigger" : "bigger"} disabled={!drawn} onClick={save}><Icon name="download" />{m.card_save}</button></div>}</div>
    {!d && !error ? <Skeleton label={w.wait} /> : d && !empty && <canvas ref={canvas} width={W} height={H} role="img" aria-label={m.card_alt.replace("{0}", name).replace("{1}", month).replace("{2}", String(d.fixed)).replace("{3}", String(d.received))} />}</section>;
}
