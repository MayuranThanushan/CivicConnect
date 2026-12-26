import { useEffect, useState, type FormEvent } from "react";
import { authenticator, codeOf, enterCode } from "../api.ts";
import { Title, useLoad } from "../ui.tsx";
import { w } from "./shared.tsx";

export function TwoStep({ done, leave }: { done: () => void; leave: () => void }) {
  const { data: a, error, reload } = useLoad(authenticator, "authenticator");
  const [code, setCode] = useState(""), [problem, setProblem] = useState(""), [busy, setBusy] = useState(false);
  useEffect(() => { if (error === "signed_out") leave(); }, [error, leave]);
  if (!a) return error ? <p className="err" role="alert">{w[error]} <button className="alt" onClick={reload}>Try again</button></p> : <p>{w.wait}</p>;
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setProblem("");
    try { await enterCode(a!.id, code.replace(/\s/g, "")); done(); }
    catch (x) { if (codeOf(x) === "signed_out") return leave(); setProblem(w[codeOf(x)]); setBusy(false); }
  }
  return <form onSubmit={submit}><Title>{a.setup ? "Protect your account" : "Enter your code"}</Title>
    {a.setup ? <><p>Open a free authenticator app on your phone, such as Google Authenticator. Scan this picture, then type the six digits it shows.</p>
      <img className="qr" src={a.setup.picture} alt="Code to scan with an authenticator app" />
      <p className="small">Cannot scan? Type this key into the app: <code>{a.setup.secret}</code></p></>
      : <p>Open your authenticator app and type the six digits for CivicConnect.</p>}
    <label htmlFor="code">Six-digit code</label><input id="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required value={code} onChange={(e) => setCode(e.target.value)} />
    <p className="err" role="alert">{problem}</p><p><button className="wide" disabled={busy}>Continue</button></p></form>;
}
