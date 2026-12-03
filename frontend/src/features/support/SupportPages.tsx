import { Headset, HelpCircle } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthRestoreState } from "../../components/AuthRestoreState";
import { Button } from "../../components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../../components/ui/card";
import { useAuth } from "../../lib/auth";
import { useI18n } from "../../lib/i18n";
import { useHistoryDepth } from "../../lib/navigation";
import { PageFrame } from "../pages/PageFrame";
import { SupportChat } from "./SupportChat";
import { SupportFaq } from "./SupportFaq";

function supportReturnTarget(state: unknown): "/home" | "/me" {
  return state && typeof state === "object" && "from" in state && state.from === "/home" ? "/home" : "/me";
}

function SupportEntry({ authenticated }: { authenticated: boolean }) {
  const { t } = useI18n();
  const { state } = useLocation();
  return (
    <Card className="self-start overflow-hidden border border-white/[0.08] bg-brand-surface">
      <CardHeader className="bg-brand-surface">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-accent/10 text-brand-accent"><Headset className="h-5 w-5" /></span>
          <div>
            <CardTitle>{t("BTCBOX Help Center")}</CardTitle>
            {!authenticated && <CardDescription>{t("Public support information is available without signing in.")}</CardDescription>}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-brand-text-secondary">
        {authenticated ? (
          <Button asChild><Link to="/support/chat" state={{ from: supportReturnTarget(state), fromSupportHelp: true }}>{t("Your conversation")}</Link></Button>
        ) : (
          <>
            <p>{t("For account-specific questions, deposit or withdrawal reviews, and private conversation history, sign in to your BTCBOX account first.")}</p>
            <Button asChild><Link to="/login">{t("Sign in to contact support")}</Link></Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function SupportPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { status } = useAuth();

  return (
    <PageFrame title="Customer support" tone="support" onBack={() => navigate(supportReturnTarget(state), { replace: true })}>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(360px,.88fr)_minmax(0,1.12fr)] lg:gap-5">
        <div className="min-w-0">
          {status === "loading" ? <AuthRestoreState /> : <SupportEntry authenticated={status === "authenticated"} />}
        </div>
        <div className="min-w-0"><SupportFaq /></div>
      </div>
    </PageFrame>
  );
}

export function SupportConversationPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { status, accountUid } = useAuth();
  const { t } = useI18n();
  const historyDepth = useHistoryDepth();
  const back = () => {
    if (historyDepth > 0 && (state?.fromSupportHelp === true || state?.fromMySupport === true)) {
      navigate(-1);
      return;
    }
    if (state?.fromMySupport === true) navigate("/me", { replace: true });
    else navigate("/support", { replace: true, state: { from: supportReturnTarget(state) } });
  };

  return (
    <PageFrame title="Your conversation" tone="support" className="h-full min-h-0 max-w-3xl!" onBack={back} action={
      <Link to="/support" state={{ from: supportReturnTarget(state) }} aria-label={t("Frequently asked questions")} title={t("Frequently asked questions")} className="inline-flex size-11 items-center justify-center rounded-lg border border-brand-border text-brand-text-secondary hover:text-brand-text">
        <HelpCircle aria-hidden="true" className="h-5 w-5" />
      </Link>
    }>
      {status === "loading" ? <AuthRestoreState /> : status === "authenticated" && accountUid ? (
        <div className="flex min-h-0 flex-1 flex-col"><SupportChat key={accountUid} standalone /></div>
      ) : (
        <SupportEntry authenticated={false} />
      )}
    </PageFrame>
  );
}
