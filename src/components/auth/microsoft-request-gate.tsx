import { ShieldCheck } from "lucide-react";
import { MicrosoftSignInButton } from "@/components/auth/microsoft-sign-in-button";

type Props = { returnTo: string; authenticated: boolean };

/** Require Microsoft SSO for dashboard requests. */
export function MicrosoftRequestGate({ returnTo, authenticated }: Props) {
  return (
    <section
      className="mx-auto flex max-w-7xl items-center justify-center px-5 pt-12 pb-12 sm:px-8 sm:pt-20"
      aria-labelledby="microsoft-portal-title"
    >
      <div className="surface-card border-border w-full max-w-lg rounded-[32px] border px-6 py-10 text-center sm:px-12 sm:py-14">
        <div className="bg-info/10 text-info mx-auto flex h-16 w-16 items-center justify-center rounded-[22px]">
          <ShieldCheck className="h-8 w-8" aria-hidden="true" />
        </div>
        <p className="text-info mt-7 text-xs font-bold tracking-[0.18em] uppercase">
          TechHub · Secure request
        </p>
        <h1
          id="microsoft-portal-title"
          className="mt-3 text-2xl font-semibold tracking-tight sm:text-3xl"
        >
          Sign in with your Microsoft work account
        </h1>
        <p className="text-muted-foreground mx-auto mt-4 max-w-sm text-sm leading-7">
          {authenticated
            ? "This session was not authenticated with Microsoft. Continue with your work account to submit the request."
            : "Sign in with your barq work account to submit this TechHub request."}
        </p>
        <div className="mx-auto mt-8 max-w-sm">
          <MicrosoftSignInButton
            callbackURL={returnTo}
            reauthenticate={authenticated}
          />
        </div>
        <p className="text-muted-foreground mt-7 text-xs leading-5">
          Only authorized employees with TechHub request permissions can submit.
        </p>
      </div>
    </section>
  );
}
