import { useCallback, useEffect, useState, type ReactNode } from "react";
import { signedIn, signOut, staffRpc, type Profile } from "../api.ts";
import { Icon, Logo, type IconName } from "../icons.tsx";
import { usePlaces } from "../places.ts";
import { Form } from "../public/Form.tsx";
import { AlertsBell, Offline, Pop, Skeleton, Skip, ThemeButton, useLoad } from "../ui.tsx";
import { Dashboard } from "./Dashboard.tsx";
import { Detail } from "./Detail.tsx";
import { Finder } from "./Finder.tsx";
import { List } from "./List.tsx";
import { Notes } from "./Notes.tsx";
import { Notices } from "./Notices.tsx";
import { People } from "./People.tsx";
import { Settings } from "./Settings.tsx";
import { council, departmentName, Face, ROLES, w } from "./shared.tsx";
import "./staff.css";
import { TwoStep } from "./TwoStep.tsx";

export default function Staff({ path }: { path: string }) {
  const leave = useCallback(() => { location.hash = "#/login"; }, []), [finding, setFinding] = useState(false);
  useEffect(() => { document.documentElement.lang = "en"; if (!signedIn()) leave(); }, [leave]);
  useEffect(() => { scrollTo(0, 0); setFinding(false); }, [path]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setFinding(true); } };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const me = useLoad(() => staffRpc<Profile>("my_profile"), "me"), { places } = usePlaces();
  useEffect(() => { if (me.error === "signed_out") leave(); }, [me.error, leave]);
  const goOut = async () => { await signOut(); location.hash = "#/"; }, out = <button className="link" onClick={goOut}>Sign out</button>;
  if (me.error === "two_step") return <main className="narrow"><div className="card slim"><TwoStep done={me.reload} leave={leave} /><p className="after">{out}</p></div></main>;
  if (!me.data) return <main className="narrow">{me.error
    ? <div className="card"><p className="err" role="alert">{me.error === "not_allowed" ? "This account is not on the staff list. Ask your council manager to add it." : w[me.error]}</p><div className="row"><button onClick={me.reload}>Try again</button><a className="btn alt" href="#/account">My complaints</a>{out}</div></div>
    : <Skeleton label={w.wait} rows={5} />}</main>;

  const { role } = me.data, leads = role !== "field", boss = role === "manager" || role === "admin";
  const [, page = "", id = ""] = path.split("/");
  const list = <List key="list" me={me.data} places={places} leave={leave} />;
  const pages: Record<string, ReactNode> = {
    list, c: <Detail key={id} id={id} me={me.data} places={places} leave={leave} />,
    ...(leads ? { new: <div className="desk"><Form w={w} lang="en" staff only={me.data.council} /></div>, notes: <Notes places={places} leave={leave} />, "": <Dashboard me={me.data} places={places} leave={leave} /> } : { "": list }),
    ...(boss ? { people: <People me={me.data} places={places} leave={leave} />, notices: <Notices me={me.data} places={places} leave={leave} /> } : {}), ...(role === "admin" ? { settings: <Settings places={places} leave={leave} /> } : {}),
  };
  const all: [string, IconName, string][] = [...(leads ? [["", "chart", "Dashboard"] as const] : []), ["list", "list", leads ? "Complaints" : "My jobs"], ...(leads ? [["new", "phone", "Take a call"] as const, ["notes", "talk", "Messages"] as const] : []),
    ...(boss ? [["people", "people", "Staff"] as const, ["notices", "notice", "Notices"] as const] : []), ...(role === "admin" ? [["settings", "gear", "Settings"] as const] : [])].map(([a, b, c]) => [a!, b as IconName, c!]);
  const links = all.map(([to, icon, name]) => <a key={to} href={`#/staff${to && `/${to}`}`} aria-current={page === to || (to === "list" && (page === "c" || (!leads && page === ""))) ? "page" : undefined}><Icon name={icon} /><span>{name}</span></a>);
  const menu = <><div className="top-line"><b>{me.data.name}</b><div className="small mute">{ROLES[role]}{me.data.department && `, ${departmentName(me.data.department)}`}<br />{me.data.council ? council(places, me.data.council) : "All councils"}</div></div><a href="#/"><Icon name="home" />Public site</a><a href="#/account"><Icon name="user" />My own complaints</a><button onClick={goOut}><Icon name="out" />Sign out</button></>;
  return <div className="work"><Skip label={w.skip} />
    <aside aria-label="Menu" className={`side-nav${all.length < 2 ? " lone" : ""}`}><a className="brand" href="#/staff"><Logo />CivicConnect</a>
      <nav aria-label="Staff">{links}</nav>
      <Pop label="" className="who" up button={<><Face name={me.data.name} /><span><b>{me.data.name}</b> {me.data.council ? council(places, me.data.council) : "All councils"}</span></>}>{menu}</Pop></aside>
    <div><div className="over"><a className="brand" href="#/staff" aria-label="CivicConnect"><Logo /></a><button className="jump" onClick={() => setFinding(true)}><Icon name="search" /><span>Find a complaint or page</span><kbd>Ctrl K</kbd></button>
      <ThemeButton label="Dark mode" /><AlertsBell staff w={w} lang="en" /><span className="small-only"><Pop label="Account menu" button={<Icon name="user" />}>{menu}</Pop></span></div>
      <Offline text={w.noSignal} />
      <main>{pages[page] ?? <p className="err" role="alert">{w.not_allowed}</p>}</main></div>
    {finding && <Finder pages={all} close={() => setFinding(false)} />}
  </div>;
}
