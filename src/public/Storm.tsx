import type { Storm as Info } from "../api.ts";
import { Icon } from "../icons.tsx";
import { more } from "../more-words.ts";
import { nameOf, usePlaces } from "../places.ts";
import { dateIn } from "../ui.tsx";
import type { Page } from "./Site.tsx";
import { EMERGENCY } from "./StormWatch.tsx";

const FIRST = ["road_flooded", "drain_blocked", "tree_danger", "manhole"] as const;
/** While a storm lasts: who to call, and the four problems that go first. */
export default function Storm({ w, lang, storms, card }: Page & { storms: Info[]; card?: boolean }) {
  const m = more[lang], { places } = usePlaces(), all = storms.find((s) => !s.council), until = all ?? (storms.length === 1 ? storms[0] : undefined);
  const where = all ? w.country : storms.slice(0, 4).map((s) => nameOf(places, s.council!, w, lang)).join(", ") + (storms.length > 4 ? " …" : "");
  return <section className={`storm${card ? " in-card" : ""}`} aria-label={m.storm_t}><div className={card ? "" : "wrap"}>
    <div><p className="storm-t"><Icon name="road_flooded" />{m.storm_t}</p><p>{where}{until && ` · ${m.storm_until.replace("{0}", dateIn(lang)(until.until, true))}`}</p>{/* The report form lists every problem anyway, so there it stays short. */}
      {!card && <><p>{m.storm_p}</p><ul className="row">{FIRST.map((c) => <li key={c}><a className="btn" href={`#/report/${c}`}><Icon name={c} />{w[c]}</a></li>)}</ul></>}</div>
    <div className="calls"><b>{m.storm_call}</b><div>{EMERGENCY.map(([n, k]) => <a key={n} href={`tel:${n}`}><b>{n}</b>{w[k]}</a>)}</div></div></div></section>;
}
