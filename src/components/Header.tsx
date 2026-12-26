"use client";

import { SignInButton, UserButton } from "@clerk/nextjs";
import { Plus, Shield, Wrench } from "lucide-react";
import type { Doc } from "../../convex/_generated/dataModel";
import { TrustedLenderBadge } from "./StatusBadge";

interface HeaderProps {
  currentUser?: Doc<"users"> | null;
  isAuthenticated: boolean;
  onOpenCreateTool?: () => void;
}

export function Header({
  currentUser,
  isAuthenticated,
  onOpenCreateTool,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-pine text-white">
            <Wrench className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block text-base font-semibold leading-tight tracking-tight text-ink">
              LendLoop
            </span>
            <span className="hidden text-xs text-ink-muted sm:block">
              Neighborhood tool-lending board
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {isAuthenticated ? (
            <>
              {currentUser && (
                <div className="hidden items-center gap-2 md:flex">
                  {currentUser.role === "admin" && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-stone-soft px-2.5 py-1 text-xs font-medium text-stone-ink">
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      Admin
                    </span>
                  )}
                  {currentUser.isTrustedLender && <TrustedLenderBadge />}
                  <span className="max-w-[180px] truncate text-sm text-ink-muted">
                    {currentUser.name || currentUser.email}
                  </span>
                </div>
              )}

              {onOpenCreateTool && (
                <button
                  type="button"
                  onClick={onOpenCreateTool}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-pine px-3.5 py-2 text-sm font-medium text-white transition-colors duration-150 hover:bg-pine-hover sm:min-h-10"
                >
                  <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">List a tool</span>
                  <span className="sm:hidden">List</span>
                </button>
              )}

              <div className="flex min-h-10 min-w-10 items-center justify-center">
                <UserButton />
              </div>
            </>
          ) : (
            <SignInButton mode="modal">
              <button
                type="button"
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-pine px-4 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors duration-150 hover:bg-pine-hover sm:min-h-10"
              >
                Sign in to lend or borrow
              </button>
            </SignInButton>
          )}
        </div>
      </div>
    </header>
  );
}
