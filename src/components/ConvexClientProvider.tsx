"use client";

import { useState, type ReactNode } from "react";
import { useAuth } from "@clerk/nextjs";
import { ConvexReactClient } from "convex/react";
import { ConvexProviderWithClerk } from "convex/react-clerk";
import { AlertCircle, Terminal, Wrench } from "lucide-react";

interface ConvexClientProviderProps {
  children: ReactNode;
  convexUrl?: string;
  clerkConfigured: boolean;
}

function ClerkConvexBridge({
  children,
  convexUrl,
}: {
  children: ReactNode;
  convexUrl: string;
}) {
  const [client] = useState(() => new ConvexReactClient(convexUrl));

  return (
    <ConvexProviderWithClerk client={client} useAuth={useAuth}>
      {children}
    </ConvexProviderWithClerk>
  );
}

function ConfigurationNotice({ missingVars }: { missingVars: string[] }) {
  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pine text-white">
              <Wrench className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight text-ink">
              LendLoop
            </span>
          </div>
          <span className="rounded-full bg-ochre-bg px-3 py-1 text-xs font-medium text-ochre-ink">
            Setup required
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="rounded-xl border border-line bg-surface p-6 sm:p-10">
          <div className="flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ochre-bg text-ochre-ink">
              <AlertCircle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-2">
              <h1 className="balance-text text-2xl font-semibold tracking-tight text-ink">
                Connect Clerk and Convex to run LendLoop
              </h1>
              <p className="pretty-text max-w-[60ch] text-base leading-relaxed text-ink-muted">
                No sample tools or bypassed authentication are rendered when
                backend environment variables are missing. Configure the
                variables below in <code className="rounded bg-surface-muted px-1.5 py-0.5 font-mono text-sm text-ink">.env.local</code> and
                restart the app.
              </p>
            </div>
          </div>

          <div className="mt-8 rounded-lg border border-line bg-canvas p-5">
            <h2 className="text-sm font-semibold text-ink">
              Missing environment variables
            </h2>
            <ul className="mt-3 space-y-2">
              {missingVars.map((envVar) => (
                <li
                  key={envVar}
                  className="flex items-center gap-2 font-mono text-sm text-brick-ink"
                >
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-brick"
                    aria-hidden="true"
                  />
                  <span>{envVar}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-6 space-y-3 rounded-lg bg-surface-muted p-5 text-sm text-ink-muted">
            <div className="flex items-center gap-2 font-medium text-ink">
              <Terminal className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Local setup steps</span>
            </div>
            <ol className="list-decimal space-y-1.5 pl-5 leading-relaxed">
              <li>
                Copy <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">.env.example</code> to{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">.env.local</code> and fill in your Clerk publishable and secret keys.
              </li>
              <li>
                Run <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">npx convex dev</code> to generate{" "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs text-ink">NEXT_PUBLIC_CONVEX_URL</code> and push the schema and functions.
              </li>
              <li>
                Configure Clerk JWT issuer domain in your Convex deployment so
                authenticated queries can verify tokens.
              </li>
            </ol>
          </div>
        </div>
      </main>
    </div>
  );
}

export function ConvexClientProvider({
  children,
  convexUrl,
  clerkConfigured,
}: ConvexClientProviderProps) {
  const missingVars: string[] = [];
  if (!clerkConfigured) {
    missingVars.push("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY");
  }
  if (!convexUrl) {
    missingVars.push("NEXT_PUBLIC_CONVEX_URL");
  }

  if (missingVars.length > 0 || !convexUrl) {
    return <ConfigurationNotice missingVars={missingVars} />;
  }

  return (
    <ClerkConvexBridge convexUrl={convexUrl}>{children}</ClerkConvexBridge>
  );
}
