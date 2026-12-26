import { useCallback, useEffect, type ReactNode } from "react";
import { signedIn, signOut, staffRpc, type Profile } from "../api.ts";
import { Icon, Logo } from "../icons.tsx";
import { usePlaces } from "../places.ts";
import { Form } from "../public/Form.tsx";
import { useLoad } from "../ui.tsx";
import { Dashboard } from "./Dashboard.tsx";
import { Detail } from "./Detail.tsx";
import { List } from "./List.tsx";
import { People } from "./People.tsx";
import { Settings } from "./Settings.tsx";
import { council, departmentName, ROLES, w } from "./shared.tsx";
import { TwoStep } from "./TwoStep.tsx";

export default function Staff({ path }: { path: string }) {
  const leave = useCallback(() => { location.hash = "#/login"; }, []);
  useEffect(() => { document.documentElement.lang = "en"; if (!signedIn()) leave(); }, [leave]);
  useEffect(() => { scrollTo(0, 0); }, [path]);
  const me = useLoad(() => staffRpc<Profile>("my_profile"), "me"), { places } = usePlaces();
  useEffect(() => { if (me.error === "signed_out") leave(); }, [me.error, leave]);
  const out = <button className="link" onClick={async () => { await signOut(); location.hash = "#/"; }}>Sign out</button>;
  if (me.error === "two_step") return <main className="narrow"><div className="card panel"><TwoStep done={me.reload} leave={leave} /><p className="after">{out}</p></div></main>;
  if (!me.data) return <main className="narrow">{me.error
    ? <><p className="err" role="alert">{me.error === "not_allowed" ? "This account is not on the staff list. Ask your council manager to add it." : w[me.error]}</p><div className="row"><button onClick={me.reload}>Try again</button><a className="btn alt" href="#/account">My complaints</a>{out}</div></>
    : <p>{w.wait}</p>}</main>;

  const { role } = me.data, leads = role !== "field", boss = role === "manager" || role === "admin";
  const [, page = "", id = ""] = path.split("/");
  const list = <List key="list" me={me.data} places={places} leave={leave} />;
  const pages: Record<string, ReactNode> = {
    list, c: <Detail key={id} id={id} me={me.data} places={places} leave={leave} />,
    ...(leads ? { new: <div className="narrow-block"><Form w={w} lang="en" staff only={me.data.council} /></div>, "": <Dashboard me={me.data} places={places} leave={leave} /> } : { "": list }),
    ...(boss ? { people: <People me={me.data} places={places} leave={leave} /> } : {}), ...(role === "admin" ? { settings: <Settings places={places} leave={leave} /> } : {}),
  };
  const link = (to: string, icon: Parameters<typeof Icon>[0]["name"], name: string) => <a href={`#/staff${to && `/${to}`}`} aria-current={page === to || (to === "list" && page === "c") || (!leads && to === "list" && page === "") ? "page" : undefined}><Icon name={icon} /><span>{name}</span></a>;
  return <div className="work">
    <aside><a className="brand" href="#/staff"><Logo />CivicConnect</a>
      <nav aria-label="Staff">{leads && link("", "chart", "Dashboard")}{link("list", "list", leads ? "Complaints" : "My jobs")}{leads && link("new", "phone", "Take a call")}{boss && link("people", "people", "Staff")}{role === "admin" && link("settings", "gear", "Councils and rules")}</nav>
      <div className="who"><b>{me.data.name}</b><span>{ROLES[role]}{me.data.department && `, ${departmentName(me.data.department)}`}</span><span>{me.data.council ? council(places, me.data.council) : "All councils"}</span><span className="row"><a href="#/">Public site</a>{out}</span></div></aside>
    <main>{pages[page] ?? <p className="err" role="alert">{w.not_allowed}</p>}</main>
  </div>;
}
