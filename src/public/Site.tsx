import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CATEGORIES, onSession, rpc, signedIn, signOut } from "../api.ts";
import { Icon, Logo } from "../icons.tsx";
import { firstLanguage, LANGUAGES, words, type Language, type Words } from "../i18n.ts";
import { Title } from "../ui.tsx";
import { MyAccount, NewPassword, Reset, SignIn, SignUp } from "./Account.tsx";
import { Form } from "./Form.tsx";
import { Home } from "./Home.tsx";
import { Lookup, Track } from "./Track.tsx";

export type Page = { w: Words; lang: Language };
export const useSignedIn = () => useSyncExternalStore(onSession, signedIn);

export function Site({ path }: { path: string }) {
  const [lang, setLang] = useState<Language>(firstLanguage), inside = useSignedIn(), menu = useRef<HTMLDetailsElement>(null);
  const [staff, setStaff] = useState(false);
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem("civicconnect.lang", lang); } catch { /* private mode */ } }, [lang]);
  useEffect(() => { if (menu.current) menu.current.open = false; scrollTo(0, 0); }, [path]);
  useEffect(() => {
    let on = true;
    setStaff(false);
    if (inside) rpc<{ staff: string | null }>("my_account").then((a) => { if (on) setStaff(a.staff !== null); }, () => {});
    return () => { on = false; };
  }, [inside]);
  const page = { w: words[lang], lang }, { w } = page;
  const [, name = "", rest = ""] = path.split("/").map(decodeSafe);
  const pages: Record<string, ReactNode> = {
    report: <Form key={path} {...page} start={place(rest)} category={CATEGORIES.find((c) => c === rest)} />, track: <Lookup key={rest} {...page} start={rest} />, t: <Track key={rest} {...page} token={rest} />,
    login: <SignIn {...page} />, register: <SignUp {...page} />, reset: <Reset {...page} />, "new-password": <NewPassword {...page} />, account: inside ? <MyAccount {...page} /> : <SignIn {...page} />, privacy: <Privacy {...page} />,
  };
  const at = (to: string) => (`/${name}` === to ? "page" as const : undefined);
  const links = <><a href="#/report" aria-current={at("/report")}>{w.nav_report}</a><a href="#/track" aria-current={at("/track")}>{w.nav_track}</a>
    {inside ? <><a href="#/account" aria-current={at("/account")}>{w.myComplaints}</a>{staff && <a href="#/staff">{w.workspace}</a>}<button className="link" onClick={() => { void signOut(); location.hash = "#/"; }}>{w.signOut}</button></>
      : <a href="#/login" aria-current={at("/login")}>{w.signIn}</a>}</>;
  return <>
    <header className="top"><div className="bar">
      <a className="brand" href="#/"><Logo />CivicConnect</a>
      <nav className="wide-nav" aria-label="Main">{links}</nav>
      <div className="langs" role="group" aria-label="Language">{LANGUAGES.map(([code, label]) => <button key={code} lang={code} aria-pressed={code === lang} onClick={() => setLang(code)}>{label}</button>)}</div>
      <details className="small-nav" ref={menu}><summary aria-label="Menu"><Icon name="menu" /></summary><nav aria-label="Main">{links}</nav></details>
    </div></header>
    <main className={pages[name] ? (name === "account" && inside ? "" : "narrow") : "front"}>{pages[name] ?? <Home {...page} inside={inside} />}</main>
    <footer className="foot"><div className="bar"><span>{w.trial}</span><span><a href="#/privacy">{w.privacyLink}</a> <a href="#/track">{w.nav_track}</a> {!inside && <a href="#/login">{w.signIn}</a>}</span></div></footer>
  </>;
}
const decodeSafe = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/** A place from a poster link such as #/report/6.87470,79.86060 */
function place(text: string) {
  const m = text.match(/^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)$/);
  return m ? { lat: Number(m[1]), lng: Number(m[2]) } : undefined;
}

function Privacy({ w }: Page) {
  const email: string = import.meta.env.VITE_CONTACT_EMAIL ?? "";
  return <><Title>{w.p_title}</Title><p>{w.p1}</p><p>{w.p2}</p><p>{w.p3}</p><p>{w.p4}</p><p>{w.p5}</p><p>{w.p6} {email && <a href={`mailto:${email}`}>{email}</a>}</p></>;
}
