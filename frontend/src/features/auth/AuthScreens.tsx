import { PIN_POLICY } from "@dewats/contracts";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Banner, Button, Field, Icon, PinPad } from "../../ui";
import { AuthError, DEMO_USERS, MOCK_AUTH, useSession } from "./session";
import "./auth.css";

function Shell({ title, icon, children, home }: { title: string; icon: "phone" | "lock" | "shield"; children: ReactNode; home?: boolean }) {
  const { t } = useTranslation();
  return (
    <main className="auth">
      <div className="auth__card card">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <img src="/brand/dewats-om-logo.png" alt={`${t("app.name")} — Operation and Maintenance`} className="auth__logo" />
          {home && <a href="/" className="small">What is this app?</a>}
        </div>
        <div className="row">
          <Icon name={icon} size={24} />
          <h1>{title}</h1>
        </div>
        {children}
      </div>
    </main>
  );
}

/** Normalise "90000 00003" or "+91 9000000003" to +919000000003. */
const toE164 = (raw: string) => {
  const digits = raw.replace(/\D/g, "");
  return digits.length === 10 ? `+91${digits}` : `+${digits}`;
};

export function SignIn() {
  const { t } = useTranslation();
  const session = useSession();
  const [phone, setPhone] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) {
      const c = e instanceof AuthError ? e.code : "";
      setError(c === "unknown_phone" ? t("auth.unknownPhone") : c === "no_access" ? t("auth.noAccess") : c === "wrong_code" ? t("auth.wrongCode") : String(e));
    } finally { setBusy(false); }
  };

  if (!sentTo) {
    const submit = (e: FormEvent) => { e.preventDefault(); const p = toE164(phone); void run(async () => { await session.requestOtp(p); setSentTo(p); }); };
    return (
      <Shell title={t("auth.phoneTitle")} icon="phone" home>
        <form className="stack" onSubmit={submit}>
          <Field label={t("auth.phoneLabel")} hint={t("auth.phoneHint")} error={error} type="tel" inputMode="tel" autoComplete="tel"
            value={phone} onChange={(e) => setPhone(e.target.value)} required />
          <Button size="lg" block disabled={busy || phone.replace(/\D/g, "").length < 10}>{t("auth.sendCode")}</Button>
        </form>
        {MOCK_AUTH && (
          <div className="stack-sm">
            <Banner>{t("auth.mockNotice")}</Banner>
            <div className="auth__demo">
              {DEMO_USERS.map((u) => (
                <button key={u.id} type="button" className="chip" onClick={() => setPhone(u.phone)}>
                  {t(`roles.${u.role}`)}
                </button>
              ))}
            </div>
          </div>
        )}
      </Shell>
    );
  }

  const verify = (e: FormEvent) => { e.preventDefault(); void run(() => session.verifyOtp(sentTo, code)); };
  return (
    <Shell title={t("auth.codeTitle")} icon="phone">
      <p className="muted">{t("auth.codeSent", { phone: sentTo })}</p>
      <form className="stack" onSubmit={verify}>
        <Field label={t("auth.codeLabel")} error={error} className="input--code" inputMode="numeric" autoComplete="one-time-code"
          maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
        <Button size="lg" block disabled={busy || code.length !== 6}>{t("auth.verify")}</Button>
        <Button type="button" variant="ghost" onClick={() => { setSentTo(null); setCode(""); setError(null); }}>{t("auth.changeNumber")}</Button>
      </form>
    </Shell>
  );
}

export function SetPin() {
  const { t } = useTranslation();
  const session = useSession();
  const [first, setFirst] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pin.length !== PIN_POLICY.length) return;
    if (first === null) {
      setFirst(pin);
      setPin("");
      return;
    }
    if (pin !== first) {
      setError(t("auth.pinMismatch"));
      setFirst(null);
      setPin("");
      return;
    }
    session.setPin(pin).catch((e: unknown) => {
      const why = e instanceof AuthError ? String(e.detail) : "";
      setError(t(`auth.pinWeak.${why}`, { defaultValue: t("auth.pinMismatch") }));
      setFirst(null);
      setPin("");
    });
  }, [pin, first, session, t]);

  return (
    <Shell title={first === null ? t("auth.setPinTitle") : t("auth.confirmPinTitle")} icon="lock">
      <p className="muted">{t("auth.setPinHelp")}</p>
      {error && <Banner tone="error">{error}</Banner>}
      <PinPad length={PIN_POLICY.length} value={pin} onChange={(v) => { setError(null); setPin(v); }} />
    </Shell>
  );
}

export function Unlock() {
  const { t } = useTranslation();
  const session = useSession();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pin.length !== PIN_POLICY.length) return;
    setBusy(true);
    session.unlock(pin).catch((e: unknown) => {
      if (e instanceof AuthError && e.code === "wrong_pin") setError(t("auth.wrongPin", { left: e.detail }));
      setPin("");
    }).finally(() => setBusy(false));
  }, [pin, session, t]);

  return (
    <Shell title={t("auth.unlockTitle")} icon="lock">
      {session.user && <p className="muted">{session.user.name}</p>}
      {error && <Banner tone="error">{error}</Banner>}
      <PinPad length={PIN_POLICY.length} value={pin} onChange={(v) => { setError(null); setPin(v); }} disabled={busy} />
      <Button variant="ghost" onClick={() => session.signOut()}>{t("auth.forgotPin")}</Button>
    </Shell>
  );
}
