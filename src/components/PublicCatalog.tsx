"use client";

import { SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, PackageOpen, Lock } from "lucide-react";
import { api } from "../../convex/_generated/api";
import { CATEGORY_LABELS } from "@/lib/constants";
import { Header } from "./Header";

export function PublicCatalog() {
  const tools = useQuery(api.tools.listPublicTools, {});

  const isLoading = tools === undefined;
  const toolCount = tools?.length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Header isAuthenticated={false} />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <section className="grid gap-8 border-b border-line pb-12 lg:grid-cols-12 lg:items-end">
          <div className="space-y-5 lg:col-span-8">
            <h1 className="balance-text text-3xl font-semibold leading-[1.08] tracking-tight text-ink sm:text-5xl">
              Borrow what you need. Lend what you don’t.
            </h1>
            <p className="pretty-text max-w-[60ch] text-base leading-relaxed text-ink-muted sm:text-lg">
              LendLoop is a shared tool board for neighbors. Browse what is
              currently on the shelf below, then sign in to see condition notes,
              request dates, or list tools from your own garage.
            </p>
            <div className="pt-1">
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-pine px-5 py-2.5 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover"
                >
                  <span>Sign in to lend or borrow</span>
                  <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                </button>
              </SignInButton>
            </div>
          </div>

          <div className="lg:col-span-4 lg:flex lg:justify-end">
            <div className="rounded-xl border border-line bg-surface p-5 lg:min-w-[240px]">
              <p className="text-sm text-ink-muted">Shared shelf items</p>
              <p className="tabular-nums mt-1 text-3xl font-semibold tracking-tight text-ink">
                {isLoading ? "—" : toolCount}
              </p>
              <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-subtle">
                <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Names and categories only until signed in</span>
              </p>
            </div>
          </div>
        </section>

        <section className="pt-10" aria-labelledby="public-catalog-heading">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
            <h2
              id="public-catalog-heading"
              className="text-xl font-semibold tracking-tight text-ink"
            >
              Public catalog
            </h2>
            <p className="text-sm text-ink-muted">
              Owner details and pickup requests stay private to signed-in
              neighbors.
            </p>
          </div>

          {isLoading ? (
            <div
              className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
              aria-label="Loading public catalog"
            >
              {Array.from({ length: 6 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-xl border border-line bg-surface p-5"
                >
                  <div className="h-5 w-3/4 rounded bg-surface-muted" />
                  <div className="mt-3 h-5 w-24 rounded-full bg-surface-muted" />
                </div>
              ))}
            </div>
          ) : toolCount === 0 ? (
            <div className="mt-6 rounded-xl border border-line bg-surface px-6 py-14 text-center">
              <PackageOpen
                className="mx-auto h-9 w-9 text-ink-subtle"
                aria-hidden="true"
              />
              <h3 className="mt-4 text-base font-semibold text-ink">
                No tools listed yet
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm leading-relaxed text-ink-muted">
                Be the first neighbor to add a drill, ladder, mixer, or camping
                tent to the shared shelf.
              </p>
              <div className="mt-6">
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line-strong bg-surface px-4 py-2 text-sm font-medium text-ink transition-colors duration-150 hover:bg-surface-muted"
                  >
                    Sign in to list the first tool
                  </button>
                </SignInButton>
              </div>
            </div>
          ) : (
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <li
                  key={tool._id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5"
                >
                  <h3 className="text-base font-medium leading-snug text-ink">
                    {tool.name}
                  </h3>
                  <div>
                    <span className="inline-flex items-center rounded-full bg-surface-muted px-2.5 py-1 text-xs font-medium text-ink-muted">
                      {CATEGORY_LABELS[tool.category] ?? tool.category}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>LendLoop</span>
          <span>
            Public view shows tool names and categories only. Zero neighbor
            contact details are exposed before sign-in.
          </span>
        </div>
      </footer>
    </div>
  );
}
