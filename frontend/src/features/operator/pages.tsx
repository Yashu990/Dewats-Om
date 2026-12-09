import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Button, Card, Chip, EmptyState, Icon } from "../../ui";
import { LANGUAGES, setLanguage } from "../../i18n";
import { useSession } from "../auth/session";

/** Today list. Filled by the sync engine (lane F2) once lane B4 serves occurrences. */
export function TodayPage() {
  const { t } = useTranslation();
  return (
    <div className="stack">
      <h1>{t("nav.today")}</h1>
      <EmptyState icon="today" title={t("operator.todayEmptyTitle")}>
        <p>{t("operator.todayEmpty")}</p>
      </EmptyState>
    </div>
  );
}

/** Flag a problem. The full flow (module → symptom → photo → voice-note) comes with lane F3. */
export function FlagPage() {
  const { t } = useTranslation();
  return (
    <div className="stack">
      <h1>{t("operator.flagTitle")}</h1>
      <EmptyState icon="flag" title={t("operator.flagTitle")}>
        <p>{t("operator.flagEmpty")}</p>
      </EmptyState>
    </div>
  );
}

export function MePage() {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useSession();
  return (
    <div className="stack">
      <h1>{t("nav.me")}</h1>
      <Card>
        <div className="stack-sm">
          <h2>{user?.name}</h2>
          <p className="small muted">{t("me.role")}: {user && t(`roles.${user.role}`)}</p>
          <p className="small muted">{t("me.phone")}: {user?.phone}</p>
        </div>
      </Card>
      <Card>
        <div className="stack-sm">
          <p className="field__label">{t("me.language")}</p>
          <div className="row">
            {LANGUAGES.map((l) => <Chip key={l.code} active={i18n.language === l.code} onClick={() => setLanguage(l.code)}>{l.label}</Chip>)}
          </div>
        </div>
      </Card>
      <Link to="/help" className="btn btn--secondary btn--lg btn--block"><Icon name="help" />{t("nav.help")}</Link>
      <Button variant="ghost" size="lg" block icon="logout" onClick={signOut}>{t("nav.signOut")}</Button>
    </div>
  );
}
