import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { codeOf, rpc, sendResetLink, setPassword, signIn, signOut, signUp, staffRpc, type Account, type ErrorCode, type MyReport } from "../api.ts";
import { badText, goodEmail, goodName, goodPassword, phoneLK } from "../check.ts";
import { Icon, Tile, type IconName } from "../icons.tsx";
import { nameOf, usePlaces } from "../places.ts";
import { Board } from "../sign.tsx";
import { dayIn, Skeleton, Title, toast, useFresh, useLoad } from "../ui.tsx";
import { TwoStep } from "../staff/TwoStep.tsx";
import { forgetAll, mine, myNotes } from "./saved.ts";
import { Road } from "./Track.tsx";
import type { Page } from "./Site.tsx";

const badName = (s: string, w: Page["w"]) => !goodName(s) && (badText(s) === "rude" ? w.rude : w.badName);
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
/** The form on one side, the name board on the other. */
const Panel = ({ w, children }: { w: Page["w"]; children: ReactNode }) => <><div className="gate-form">{children}</div><aside className="gate-side" aria-hidden="true"><p>{w.side_t}</p><div className="stand"><Board c="street_light" top={<><b className="nums">CMB-1024</b><Icon name="check" /></>} /></div><div className="lane" /></aside></>;

/** Staff go to their workspace and citizens to their complaints. */
export async function openRightPage() {
  const me = await rpc<Account>("my_account");
  location.hash = me.staff ? "#/staff" : "#/account";
}

export function SignIn({ w }: Page) {
  const [email, setEmail] = useState(""), [password, setPass] = useState(""), work = useWork(w, () => ({ email: !goodEmail(email) && w.badEmail, password: !password && w.needPass }));
  return <Panel w={w}><form noValidate onSubmit={work.run(async () => { await signIn(email.trim(), password); await openRightPage(); })}><Title>{w.signIn}</Title><p className="lead">{w.loginLead}</p>
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required autoComplete="current-password" value={password} onChange={(e) => setPass(e.target.value)} />
    {work.alert}<button className="wide bigger" disabled={work.busy}>{w.signIn}</button></form>
    <p className="after"><a href="#/reset">{w.forgot}</a></p><p>{w.newHere} <a href="#/register">{w.register}</a></p></Panel>;
}

export function SignUp({ w }: Page) {
  const [name, setName] = useState(""), [email, setEmail] = useState(""), [password, setPass] = useState(""), [sent, setSent] = useState(false), work = useWork(w, () => ({ name: badName(name, w), email: !goodEmail(email) && w.badEmail, password: !goodPassword(password, email) && w.badPass }));
  if (sent) return <Panel w={w}><Title>{w.register}</Title><p role="status">{w.checkEmail}</p></Panel>;
  return <Panel w={w}><form noValidate onSubmit={work.run(async () => { if (await signUp(email.trim(), password, name.trim())) location.hash = "#/account"; else setSent(true); })}><Title>{w.register}</Title><p className="lead">{w.acct_p}</p>
    <Field id="name" wrong={work.wrong} label={w.name} required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} help={w.phoneHelp} />
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPass(e.target.value)} help={w.passHelp} />
    {work.alert}<button className="wide bigger" disabled={work.busy}>{w.register}</button></form>
    <p className="after">{w.haveAccount} <a href="#/login">{w.signIn}</a> · <a href="#/privacy">{w.privacyLink}</a></p></Panel>;
}

export function Reset({ w }: Page) {
  const [email, setEmail] = useState(""), [sent, setSent] = useState(false), work = useWork(w, () => ({ email: !goodEmail(email) && w.badEmail }));
  return <Panel w={w}><Title>{w.forgot}</Title>{sent ? <p role="status">{w.linkSent}</p> : <form noValidate onSubmit={work.run(async () => { await sendResetLink(email.trim()); setSent(true); })}>
    <Field id="email" wrong={work.wrong} label={w.email} type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />{work.alert}<button className="wide bigger" disabled={work.busy}>{w.sendLink}</button></form>}
    <p className="after"><a href="#/login">{w.signIn}</a></p></Panel>;
}

export function NewPassword({ w }: Page) {
  const [password, setPass] = useState(""), [passed, setPassed] = useState(false), work = useWork(w, () => ({ password: !goodPassword(password) && w.badPass }));
  // Staff with two-step sign-in must show their code before changing the password.
  if (work.error === "two_step" && !passed) return <Panel w={w}><TwoStep done={() => setPassed(true)} leave={() => { location.hash = "#/login"; }} /></Panel>;
  return <Panel w={w}><form noValidate onSubmit={work.run(async () => { await setPassword(password); await openRightPage(); })}><Title>{w.newPassword}</Title>
    <Field id="password" wrong={work.wrong} reveal={w.showPass} label={w.password} type="password" required minLength={10} autoComplete="new-password" value={password} onChange={(e) => setPass(e.target.value)} help={w.passHelp} />
    {!(passed && work.error === "two_step") && work.alert}<button className="wide bigger" disabled={work.busy}>{w.save}</button></form></Panel>;
}

const FINISHED = ["closed", "unconfirmed", "rejected"];

export function MyAccount({ w, lang, me, part }: Page & { me: Account | null; part: string }) {
  const { data: list, error, reload } = useLoad(() => staffRpc<MyReport[]>("my_reports"), "mine");
  useFresh(reload);
  const link = (to: string, icon: IconName, text: string, n?: number) => <a href={`#/account${to}`} aria-current={part === to.slice(1) ? "page" : undefined}><Icon name={icon} />{text}{n ? <span className="count">{n}</span> : null}</a>;
  return <div className="me"><aside><p className="hi">{me ? w.hi.replace("{0}", me.name.split(" ")[0]!) : "\u00a0"}</p>
    <nav aria-label={w.account}>{link("", "list", w.myComplaints, list?.filter((r) => !FINISHED.includes(r.status)).length)}<a href="#/street"><Icon name="pin" />{w.nav_street}</a><a href="#/ask"><Icon name="talk" />{w.nav_ask}</a>{link("/details", "user", w.myDetails)}{me?.staff && <a href="#/staff"><Icon name="chart" />{w.workspace}</a>}
      <button type="button" onClick={() => { void signOut(); location.hash = "#/"; }}><Icon name="out" />{w.signOut}</button></nav></aside>
    <div>{part === "details" ? <Details w={w} lang={lang} staff={Boolean(me?.staff)} /> : <Reports w={w} lang={lang} list={list} error={error} reload={reload} />}</div></div>;
}

function Reports({ w, lang, list, error, reload }: Page & { list?: MyReport[]; error?: ErrorCode; reload: () => Promise<void> }) {
  const { places } = usePlaces(), day = dayIn(lang), [guest, setGuest] = useState(mine), work = useWork(w), [busy, setBusy] = useState("");
  const extra = guest.filter((g) => !list?.some((r) => r.ref === g.ref));
  const asks = list?.filter((r) => r.status === "fix_submitted" && !r.answered) ?? [], done = list?.filter((r) => FINISHED.includes(r.status)) ?? [], moving = list?.filter((r) => !asks.includes(r) && !done.includes(r)) ?? [];
  // A reply comes before anything that is only moving along.
  moving.sort((a, b) => Number(b.reply) - Number(a.reply));
  async function answer(r: MyReport, fixed: boolean) {
    setBusy(r.ref);
    // The report opens next, to rate the work or to say what is still wrong.
    try { await rpc("answer_fix", { p_token: r.ref, p_fixed: fixed }); location.hash = `#/t/${r.ref}`; }
    catch (e) { toast(w[codeOf(e)]); setBusy(""); await reload(); }
  }
  const where = (r: MyReport) => [r.place, nameOf(places, r.council, w, lang)].filter(Boolean).join(", ");
  const row = (r: MyReport) => <li key={r.ref}><a className="trip" href={`#/t/${r.ref}`}><Tile c={r.category} /><span className="what"><b>{w[r.category]}</b><span className="mute">{where(r)}</span></span>
    <span className="how"><Road status={r.status} /><b>{w[`s_${r.status}`]}</b></span>
    <span className="when">{r.reply && !FINISHED.includes(r.status) ? <span className="tag fix_submitted">{w.newReply}</span> : r.overdue ? <span className="tag late">{w.e_overdue}</span> : !FINISHED.includes(r.status) && r.status !== "fix_submitted" ? <span>{w.fixBy.replace("{0}", day(r.due_at))}</span> : null}<span className="small mute nums">{r.ref}</span></span></a></li>;
  return <>
    <div className="head"><Title>{w.myComplaints}</Title><a className="btn go bigger push wide-only" href="#/report"><Icon name="plus" />{w.nav_report}</a></div>
    {error && <p className="err" role="alert">{w[error]} <button className="link" onClick={reload}>{w.retry}</button></p>}
    {list && extra.length > 0 && <form className="note blue" onSubmit={work.run(async () => { await staffRpc("claim_reports", { p_tokens: [...extra.map((g) => g.token), ...myNotes()].slice(0, 50) }); forgetAll(); setGuest([]); await reload(); })}>
      <b>{w.onPhone}: {extra.map((g) => g.ref).join(", ")}</b><p>{w.claimText}</p>{work.alert}<button disabled={work.busy}>{w.claim}</button></form>}
    {!list && !error && <Skeleton label={w.wait} />}
    {list?.length === 0 && extra.length === 0 && <div className="nothing"><p>{w.none}</p><a className="btn bigger" href="#/report">{w.nav_report}<Icon name="right" /></a></div>}
    {asks.length > 0 && <section><h2>{w.needs_t}</h2>{asks.map((r) => <article className="asking" key={r.ref}><div><p className="big">{w.ask}</p><p><b>{w[r.category]}</b><br />{where(r)} · <span className="nums">{r.ref}</span></p></div>
      <div className="row"><button className="bigger" disabled={busy !== ""} onClick={() => answer(r, true)}><Icon name="check" />{w.yes}</button><button className="line bigger" disabled={busy !== ""} onClick={() => answer(r, false)}>{w.no}</button><a href={`#/t/${r.ref}`}>{w.look}</a></div></article>)}</section>}
    {moving.length > 0 && <section><h2>{w.moving_t}</h2><ul className="trips">{moving.map(row)}</ul></section>}
    {done.length > 0 && <section><h2>{w.done_t}</h2><ul className="trips done">{done.map(row)}</ul></section>}
  </>;
}

type Channels = { email: boolean; sms: boolean; phone: boolean; email_on: boolean; sms_on: boolean };
/** Email and text alerts. Off until the person asks for them. */
function Tell({ w, lang, fresh }: Page & { fresh: boolean }) {
  const { data, reload } = useLoad(() => staffRpc<Channels>("my_channels"), `channels ${fresh}`), [busy, setBusy] = useState(false), [done, setDone] = useState(false);
  if (!data) return null;
  async function set(over: Partial<Channels>) {
    const next = { ...data!, ...over };
    setBusy(true); setDone(false);
    try { await staffRpc("save_channels", { p_email: next.email, p_sms: next.sms, p_lang: lang }); await reload(); setDone(true); } catch (e) { toast(w[codeOf(e)]); }
    setBusy(false);
  }
  const row = (k: "email" | "sms", icon: IconName, name: string, on: boolean, help: string, off = false) => <li><label><Icon name={icon} /><span><b>{name}</b>{help && <span className="small mute">{help}</span>}{!on && !off && <span className="small mute">{w.tellLater}</span>}</span><input type="checkbox" role="switch" checked={data[k]} disabled={busy || off} onChange={(e) => void set({ [k]: e.target.checked })} /></label></li>;
  return <section className="card slim tell"><h2>{w.tell_t}</h2><p className="small mute">{w.tell_p}</p><ul>{row("email", "mail", w.tellMail, data.email_on, "")}{row("sms", "talk", w.tellText, data.sms_on, data.phone ? w.tellTextHelp : w.tellPhone, !data.phone)}</ul><p role="status" className="saved">{done && w.saved}</p></section>;
}

function Details({ w, lang, staff }: Page & { staff: boolean }) {
  const { data } = useLoad(() => staffRpc<Account>("my_account"), "me");
  const [name, setName] = useState(""), [phone, setPhone] = useState(""), [done, setDone] = useState(false), work = useWork(w, () => ({ name: badName(name, w), phone: Boolean(phone.trim()) && !phoneLK(phone) && w.badPhone }));
  useEffect(() => { if (data) { setName(data.name); setPhone(data.phone ?? ""); } }, [data]);
  return <><div className="head"><div><Title>{w.myDetails}</Title><p className="lead">{w.details_p}</p></div></div>
    {!data ? <Skeleton label={w.wait} /> : <form className="card slim" noValidate onSubmit={work.run(async () => { setDone(false); await staffRpc("save_account", { p_name: name, p_phone: phoneLK(phone) }); setDone(true); })}>
      <p className="lab">{w.email}</p><p>{data.email}</p>
      <Field id="name" wrong={work.wrong} label={w.name} required maxLength={80} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setDone(false); }} />
      <Field id="phone" wrong={work.wrong} label={w.phone} type="tel" autoComplete="tel" placeholder="077 123 4567" value={phone} onChange={(e) => { setPhone(e.target.value); setDone(false); }} help={w.phoneHelp} />
      {work.alert}<div className="row after"><button className="bigger" disabled={work.busy}>{w.save}</button><b role="status" className="saved">{done && w.saved}</b></div></form>}
    {data && <Tell key={data.phone ?? ""} w={w} lang={lang} fresh={done} />}
    {data && !staff && <details className="card slim"><summary>{w.delAccount}</summary><p>{w.delText}</p><button type="button" className="danger" disabled={work.busy} onClick={() => { if (confirm(w.delSure)) void staffRpc("delete_account").then(() => { void signOut(); location.hash = "#/"; }, (e) => toast(w[codeOf(e)])); }}>{w.delAccount}</button></details>}</>;
}
