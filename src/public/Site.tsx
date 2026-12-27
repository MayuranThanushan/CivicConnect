import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { CATEGORIES, onSession, rpc, signedIn, signOut, type Account } from "../api.ts";
import { Icon, Logo, type IconName } from "../icons.tsx";
import { firstLanguage, LANGUAGES, words, type Language, type Words } from "../i18n.ts";
import { AlertsBell, Offline, Pop, Safe, Skeleton, Skip, ThemeButton, Title } from "../ui.tsx";
import { Form } from "./Form.tsx";
import { Home } from "./Home.tsx";

// The landing page and the report form come first. The rest is fetched when it is opened, so the first visit stays small.
const account = () => import("./Account.tsx"), track = () => import("./Track.tsx"), talk = () => import("./Talk.tsx");
const Street = lazy(() => import("./Street.tsx")), Results = lazy(() => import("./Results.tsx")), Explore = lazy(() => import("./Explore.tsx").then((m) => ({ default: m.Explore })));
const Ask = lazy(() => talk().then((m) => ({ default: m.Ask }))), News = lazy(() => talk().then((m) => ({ default: m.News })));
const Lookup = lazy(() => track().then((m) => ({ default: m.Lookup }))), Track = lazy(() => track().then((m) => ({ default: m.Track })));
const SignIn = lazy(() => account().then((m) => ({ default: m.SignIn }))), SignUp = lazy(() => account().then((m) => ({ default: m.SignUp }))), Reset = lazy(() => account().then((m) => ({ default: m.Reset })));
const NewPassword = lazy(() => account().then((m) => ({ default: m.NewPassword }))), MyAccount = lazy(() => account().then((m) => ({ default: m.MyAccount })));
export type Page = { w: Words; lang: Language };
export const useSignedIn = () => useSyncExternalStore(onSession, signedIn);
const SHORT = { en: "EN", si: "සිං", ta: "த" };

export function Site({ path }: { path: string }) {
  const [lang, setLang] = useState<Language>(firstLanguage), inside = useSignedIn(), [me, setMe] = useState<Account | null>(null);
  useEffect(() => { document.documentElement.lang = lang; try { localStorage.setItem("civicconnect.lang", lang); } catch { /* private mode */ } }, [lang]);
  useEffect(() => { scrollTo(0, 0); }, [path]);
  useEffect(() => {
    let on = true;
    setMe(null);
    if (inside) rpc<Account>("my_account").then((a) => { if (on) setMe(a); }, () => {});
    return () => { on = false; };
  }, [inside]);
  const page = { w: words[lang], lang }, { w } = page;
  const [, name = "", rest = ""] = path.split("/").map(decodeSafe);
  const pages: Record<string, ReactNode> = {
    report: <Form key={path} {...page} start={place(rest)} category={CATEGORIES.find((c) => c === rest)} />, track: <Lookup key={rest} {...page} start={rest} />, t: <Track key={rest} {...page} token={rest} />, map: <Explore key={rest} {...page} start={rest} />, results: <Results key={rest} {...page} start={rest} />, street: <Street {...page} />, ask: <Ask key={rest} {...page} start={rest} />, news: <News key={rest} {...page} start={rest} />,
    login: <SignIn {...page} />, register: <SignUp {...page} />, reset: <Reset {...page} />, "new-password": <NewPassword {...page} />, account: inside ? <MyAccount {...page} me={me} part={rest} /> : <SignIn {...page} />, privacy: <Privacy {...page} />,
  };
  const gate = ["login", "register", "reset", "new-password"].includes(name) || (name === "account" && !inside), NARROW = ["privacy"];
  const at = (to: string) => (`/${name}` === to ? "page" as const : undefined);
  const tab = (to: string, icon: IconName, text: string, className = "") => <a href={`#${to}`} aria-current={at(to)} className={className}><Icon name={icon} />{text}</a>;
  const leave = () => { void signOut(); location.hash = "#/"; };
  return <>
    <Skip label={w.skip} />
    <header className={`top${pages[name] ? "" : " on-pin"}`}><div className="bar">
      <a className="brand" href="#/" aria-label="CivicConnect"><Logo /><span>CivicConnect</span></a>
      <nav className="links" aria-label="Main"><a href="#/map" aria-current={at("/map")}>{w.nav_map}</a><a href="#/results" aria-current={at("/results")}>{w.nav_results}</a><a href="#/street" aria-current={at("/street")}>{w.nav_street}</a><a className="roomy" href="#/ask" aria-current={at("/ask")}>{w.nav_ask}</a><a href="#/track" aria-current={at("/track")}>{w.trackGo}</a></nav>
      <div className="seg langs" role="group" aria-label="Language">{LANGUAGES.map(([code, label]) => <button key={code} lang={code} aria-label={code === "en" ? "EN, English" : label} title={label} aria-pressed={code === lang} onClick={() => setLang(code)}>{SHORT[code]}</button>)}</div>
      <ThemeButton label={w.dark} />
      {inside && <AlertsBell staff={false} w={w} lang={lang} />}
      {inside ? <span className="wide-only"><Pop label={w.account} button={<Icon name="user" />}>{me && <div className="top-line"><b>{me.name}</b><div className="small mute">{me.email}</div></div>}<a href="#/account"><Icon name="list" />{w.myComplaints}</a><a href="#/street"><Icon name="pin" />{w.nav_street}</a><a href="#/account/details"><Icon name="user" />{w.myDetails}</a>{me?.staff && <a href="#/staff"><Icon name="chart" />{w.workspace}</a>}<button onClick={leave}><Icon name="out" />{w.signOut}</button></Pop></span>
        : <a className="plain-link wide-only" href="#/login">{w.signIn}</a>}
      <a className="btn go wide-only" href="#/report">{w.nav_report}</a>
    </div></header>
    <Offline text={w.noSignal} />
    <main className={pages[name] ? (name === "map" ? "full" : gate ? "gate" : NARROW.includes(name) ? "narrow" : "") : "front"}><Safe key={name} w={w}><Suspense fallback={<Skeleton label={w.wait} />}>{pages[name] ?? <Home {...page} />}</Suspense></Safe></main>
    {name !== "map" && !gate && <footer className="foot"><div className="bar"><div><a className="brand" href="#/"><Logo />CivicConnect</a><p>{w.tagline}</p></div>
      <ul><li><a href="#/report">{w.nav_report}</a></li><li><a href="#/track">{w.nav_track}</a></li><li><a href="#/street">{w.nav_street}</a></li><li><a href="#/map">{w.nav_map}</a></li><li><a href="#/results">{w.nav_results}</a></li></ul>
      <ul><li><a href="#/ask">{w.nav_ask}</a></li><li><a href="#/news">{w.news_t}</a></li>{inside ? <li><a href="#/account">{w.myComplaints}</a></li> : <><li><a href="#/login">{w.signIn}</a></li><li><a href="#/register">{w.register}</a></li></>}<li><a href="#/privacy">{w.privacyLink}</a></li></ul></div></footer>}
    <nav className="tabbar" aria-label="Main">{tab("/", "home", w.nav_home)}{tab("/map", "map", w.nav_map)}{tab("/report", "plus", w.nav_short, "file-it")}{tab("/track", "search", w.trackGo)}{tab("/account", "user", w.tab_me)}</nav>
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
  return <><Title>{w.p_title}</Title><div className="card after"><p>{w.p1}</p><p>{w.p2}</p><p>{w.p_map}</p><p>{w.p_ask}</p><p>{w.p_tell}</p><p>{w.p_street}</p><p>{w.p_voice}</p><p>{w.p3}</p><p>{w.p4}</p><p>{w.p5}</p><p>{w.p6} {email && <a href={`mailto:${email}`}>{email}</a>}</p></div></>;
}
