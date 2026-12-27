import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { codeOf, rpc, sendResetLink, setPassword, signIn, signOut, signUp, staffRpc, type Account, type ErrorCode, type MyReport } from "../api.ts";
import { goodEmail, goodName, goodPassword, phoneLK } from "../check.ts";
import { Icon, Tile } from "../icons.tsx";
import { nameOf, usePlaces } from "../places.ts";
import { Blank, dateIn, PriorityTag, Skeleton, Title, useLoad } from "../ui.tsx";
import { TwoStep } from "../staff/TwoStep.tsx";
import { forgetAll, mine } from "./saved.ts";
import type { Page } from "./Site.tsx";

type Checks = Record<string, string | false | undefined>;
/** Runs a form's work once at a time. First it checks the fields; each problem is shown beside its own field. */
function useWork(w: Page["w"], checks: () => Checks = () => ({})) {
  const [busy, setBusy] = useState(false), [error, setError] = useState<ErrorCode | null>(null), [tried, setTried] = useState(false);
  const run = (work: () => Promise<unknown>) => async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault(); setError(null); setTried(true);
    const first = Object.entries(checks()).find(([, m]) => m)?.[0];
    if (first) { document.getElementById(first)?.focus(); return; }
    setBusy(true);
    try { await work(); setTried(false); } catch (x) { setError(codeOf(x)); }
    setBusy(false);
  };
  return { busy, error, run, wrong: tried ? checks() : {}, alert: <p className="err" role="alert">{error && w[error]}</p> };
}
function Field({ id, label, help, wrong, reveal, ...rest }: { id: string; label: string; help?: string; wrong?: Checks; reveal?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const bad = wrong?.[id], [open, setOpen] = useState(false);
  return <><label htmlFor={id}>{label}</label><div className={reveal ? "reveal" : undefined}><input id={id} aria-invalid={Boolean(bad)} aria-describedby={bad || help ? `${id}-help` : undefined} {...rest} type={open ? "text" : rest.type} />
    {reveal && <button type="button" aria-label={reveal} aria-pressed={open} onClick={() => setOpen(!open)}><Icon name={open ? "eyeOff" : "eye"} /></button>}</div>
    {(bad || help) && <p id={`${id}-help`} className={bad ? "wrong" : "small mute"}>{bad || help}</p>}</>;
}
const Panel = ({ children }: { children: ReactNode }) => <div className="card panel">{children}</div>;

/** Staff go to their workspace and citizens to their complaints. */
export async function openRightPage() {
  const me = await rpc<Account>("my_account");
  location.hash = me.staff ? "#/staff" : "#/account";
}

export function SignIn({ w }: Page) {
  const [email, setEmail] = useState(""), [password, setPass] = useState(""), work = useWork(w, () => ({ email: !goodEmail(email) && w.badEmail, password: !password && w.needPass }));
  return <Panel><form noValidate onSubmit={work.run(async () => { await signIn(email.trim(), password); await openRightPage(); })}><Title>{w.signIn}</Title><p className="mute">{w.loginLead}</p>
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPass(e.target.value)} />
    {work.alert}<button className="wide" disabled={work.busy}>{w.signIn}</button></form>
    <p className="after"><a href="#/reset">{w.forgot}</a></p><p>{w.newHere} <a href="#/register">{w.register}</a></p>
    {import.meta.env.DEV && !import.meta.env.VITE_SUPABASE_URL && <div className="note small"><b>Practice accounts on this computer</b><br />Password: local-only<br />citizen@example.test, field.waste@example.test, officer@example.test, manager@example.test, admin@example.test</div>}</Panel>;
}

export function SignUp({ w }: Page) {
  const [name, setName] = useState(""), [email, setEmail] = useState(""), [password, setPass] = useState(""), [sent, setSent] = useState(false), work = useWork(w, () => ({ name: !goodName(name) && w.badName, email: !goodEmail(email) && w.badEmail, password: !goodPassword(password, email) && w.badPass }));
  if (sent) return <Panel><Title>{w.register}</Title><p role="status">{w.checkEmail}</p></Panel>;
  return <Panel><form noValidate onSubmit={work.run(async () => { if (await signUp(email.trim(), password, name.trim())) location.hash = "#/account"; else setSent(true); })}><Title>{w.register}</Title><p className="mute">{w.acct_p}</p>
    <Field id="name" wrong={work.wrong} label={w.name} required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} help={w.phoneHelp} />
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPass(e.target.value)} help={w.passHelp} />
    {work.alert}<button className="wide" disabled={work.busy}>{w.register}</button></form>
    <p className="after">{w.haveAccount} <a href="#/login">{w.signIn}</a> · <a href="#/privacy">{w.privacyLink}</a></p></Panel>;
}

export function Reset({ w }: Page) {
  const [email, setEmail] = useState(""), [sent, setSent] = useState(false), work = useWork(w, () => ({ email: !goodEmail(email) && w.badEmail }));
  return <Panel><Title>{w.forgot}</Title>{sent ? <p role="status">{w.linkSent}</p> : <form noValidate onSubmit={work.run(async () => { await sendResetLink(email.trim()); setSent(true); })}>
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />{work.alert}<button className="wide" disabled={work.busy}>{w.sendLink}</button></form>}
    <p className="after"><a href="#/login">{w.signIn}</a></p></Panel>;
}

export function NewPassword({ w }: Page) {
  const [password, setPass] = useState(""), [passed, setPassed] = useState(false), work = useWork(w, () => ({ password: !goodPassword(password) && w.badPass }));
  // Staff with two-step sign-in must show their code before changing the password.
  if (work.error === "two_step" && !passed) return <Panel><TwoStep done={() => setPassed(true)} leave={() => { location.hash = "#/login"; }} /></Panel>;
  return <Panel><form noValidate onSubmit={work.run(async () => { await setPassword(password); await openRightPage(); })}><Title>{w.newPassword}</Title>
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPass(e.target.value)} help={w.passHelp} />
    {!(passed && work.error === "two_step") && work.alert}<button className="wide" disabled={work.busy}>{w.save}</button></form></Panel>;
}

export function MyAccount({ w, lang, me }: Page & { me: Account | null }) {
  const { places } = usePlaces(), date = dateIn(lang), [guest, setGuest] = useState(mine), work = useWork(w);
  const { data: list, error, reload } = useLoad(() => staffRpc<MyReport[]>("my_reports"), "mine");
  const extra = guest.filter((g) => !list?.some((r) => r.ref === g.ref));
  return <>
    <div className="head"><Title>{w.myComplaints}</Title><div className="push">{me?.staff && <a className="btn alt" href="#/staff">{w.workspace}</a>}<a className="btn go" href="#/report"><Icon name="plus" />{w.nav_report}</a></div></div>
    {error && <p className="err" role="alert">{w[error]} <button className="alt" onClick={reload}>{w.retry}</button></p>}
    {list && extra.length > 0 && <form className="note blue" onSubmit={work.run(async () => { await staffRpc("claim_reports", { p_tokens: extra.map((g) => g.token) }); forgetAll(); setGuest([]); await reload(); })}>
      <b>{w.onPhone}: {extra.map((g) => g.ref).join(", ")}</b><p>{w.claimText}</p>{work.alert}<button disabled={work.busy}>{w.claim}</button></form>}
    {!list && !error && <Skeleton label={w.wait} />}
    {list?.length === 0 && <div className="card"><Blank icon="list">{w.none}</Blank></div>}
    <div className="grid">{list?.map((r) => <a className="issue" key={r.ref} href={`#/t/${r.ref}`}><Tile c={r.category} /><span><b>{w[r.category]}</b><span>{r.place}</span>
      <span className="small mute">{r.ref} · {nameOf(places, r.council, w, lang)} · {date(r.created_at)}</span>
      <span className="row"><span className={`tag ${r.status}`}>{w[`s_${r.status}`]}</span> <PriorityTag p={r.priority} w={w} /> {r.reply && <span className="tag fix_submitted">{w.newReply}</span>} {r.overdue && <span className="tag late">{w.e_overdue}</span>}</span></span></a>)}</div>
    <Details w={w} />
  </>;
}

function Details({ w }: Pick<Page, "w">) {
  const { data } = useLoad(() => staffRpc<Account>("my_account"), "me");
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [done, setDone] = useState(false), work = useWork(w, () => ({ name: !goodName(name) && w.badName, phone: Boolean(phone.trim()) && !phoneLK(phone) && w.badPhone }));
  useEffect(() => { if (data) { setName(data.name); setPhone(data.phone ?? ""); } }, [data]);
  if (!data) return null;
  return <section className="card panel after"><h2>{w.myDetails}</h2><p className="small mute">{data.email}</p>
    <form noValidate onSubmit={work.run(async () => { setDone(false); await staffRpc("save_account", { p_name: name, p_phone: phoneLK(phone) }); setDone(true); })}>
      <Field id="name" wrong={work.wrong} label={w.name} required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      <Field id="phone" wrong={work.wrong} label={w.phone} type="tel" autoComplete="tel" placeholder="077 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} help={w.phoneHelp} />
      {work.alert}<p role="status">{done && w.saved}</p><div className="row after"><button disabled={work.busy}>{w.save}</button><button type="button" className="alt" onClick={() => { void signOut(); location.hash = "#/"; }}><Icon name="out" />{w.signOut}</button></div></form></section>;
}
