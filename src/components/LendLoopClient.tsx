"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AuthLoading,
  Authenticated,
  Unauthenticated,
  useMutation,
  useQuery,
} from "convex/react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";
import { api } from "../../convex/_generated/api";
import type { Doc } from "../../convex/_generated/dataModel";
import { getErrorMessage, type ToolWithOwner } from "@/lib/constants";
import { AdminPanelTab } from "./AdminPanelTab";
import { BorrowRequestModal } from "./BorrowRequestModal";
import { BrowseToolsTab } from "./BrowseToolsTab";
import { Header } from "./Header";
import { IncomingRequestsTab } from "./IncomingRequestsTab";
import { MyListingsTab } from "./MyListingsTab";
import { MyRequestsTab } from "./MyRequestsTab";
import { PublicCatalog } from "./PublicCatalog";
import { ToolFormModal } from "./ToolFormModal";

type WorkspaceTab = "browse" | "listings" | "my_requests" | "incoming" | "admin";

interface ToastMessage {
  id: number;
  kind: "success" | "error";
  message: string;
}

const BASE_TABS: ReadonlyArray<{ id: WorkspaceTab; label: string }> = [
  { id: "browse", label: "Browse tools" },
  { id: "listings", label: "My listings" },
  { id: "my_requests", label: "My requests" },
  { id: "incoming", label: "Incoming requests" },
];

function FullPageLoading({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-4 text-ink">
      <div className="flex items-center gap-3 rounded-xl border border-line bg-surface px-5 py-4">
        <span
          className="h-4 w-4 animate-spin rounded-full border-2 border-line border-t-pine"
          aria-hidden="true"
        />
        <span className="text-sm font-medium text-ink-muted">{label}</span>
      </div>
    </div>
  );
}

function AuthenticatedWorkspace() {
  const syncCurrentUser = useMutation(api.users.syncCurrentUser);
  const currentUser = useQuery(api.users.getCurrentUser, {});

  const hasAttemptedSync = useRef(false);
  const toastCounter = useRef(0);

  const [syncError, setSyncError] = useState<string | null>(null);
  const [requestedTab, setRequestedTab] = useState<WorkspaceTab>("browse");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [toolModalState, setToolModalState] = useState<{
    mode: "create" | "edit";
    tool: Doc<"tools"> | null;
  } | null>(null);
  const [borrowTool, setBorrowTool] = useState<ToolWithOwner | null>(null);

  const notify = useCallback((kind: "success" | "error", message: string) => {
    const id = ++toastCounter.current;
    setToasts((prev) => [...prev.slice(-3), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const runSync = useCallback(async () => {
    setSyncError(null);
    try {
      await syncCurrentUser({});
    } catch (err) {
      setSyncError(
        getErrorMessage(err, "Could not sync your account with LendLoop.")
      );
    }
  }, [syncCurrentUser]);

  useEffect(() => {
    if (hasAttemptedSync.current) return;
    hasAttemptedSync.current = true;
    void runSync();
  }, [runSync]);

  if (syncError) {
    return (
      <div className="min-h-screen bg-canvas text-ink">
        <Header isAuthenticated={true} />
        <main className="mx-auto max-w-lg px-4 py-16">
          <div
            role="alert"
            className="rounded-xl border border-line bg-surface p-6 text-center"
          >
            <AlertCircle
              className="mx-auto h-8 w-8 text-brick-ink"
              aria-hidden="true"
            />
            <h1 className="mt-4 text-lg font-semibold text-ink">
              Account sync failed
            </h1>
            <p className="mt-2 text-sm text-ink-muted">{syncError}</p>
            <button
              type="button"
              onClick={() => void runSync()}
              className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-pine px-4 py-2 text-sm font-medium text-white hover:bg-pine-hover"
            >
              Try again
            </button>
          </div>
        </main>
      </div>
    );
  }

  if (currentUser === undefined || currentUser === null) {
    return <FullPageLoading label="Loading your neighborhood board…" />;
  }

  const isAdmin = currentUser.role === "admin";
  const tabs = isAdmin
    ? [...BASE_TABS, { id: "admin" as const, label: "Admin panel" }]
    : BASE_TABS;
  const activeTab: WorkspaceTab =
    requestedTab === "admin" && !isAdmin ? "browse" : requestedTab;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink">
      <Header
        currentUser={currentUser}
        isAuthenticated={true}
        onOpenCreateTool={() => setToolModalState({ mode: "create", tool: null })}
      />

      <div className="border-b border-line bg-surface">
        <nav
          aria-label="Workspace sections"
          className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 sm:px-6"
        >
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setRequestedTab(tab.id)}
                className={`relative min-h-12 shrink-0 border-b-2 px-3.5 py-3 text-sm font-medium whitespace-nowrap transition-colors duration-150 ${
                  active
                    ? "border-pine text-pine"
                    : "border-transparent text-ink-muted hover:text-ink"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {activeTab === "browse" && (
          <BrowseToolsTab
            currentUser={currentUser}
            onRequestBorrow={(tool) => setBorrowTool(tool)}
            onNotify={notify}
          />
        )}

        {activeTab === "listings" && (
          <MyListingsTab
            onCreateTool={() =>
              setToolModalState({ mode: "create", tool: null })
            }
            onEditTool={(tool) => setToolModalState({ mode: "edit", tool })}
            onNotify={notify}
          />
        )}

        {activeTab === "my_requests" && <MyRequestsTab />}

        {activeTab === "incoming" && <IncomingRequestsTab onNotify={notify} />}

        {activeTab === "admin" && isAdmin && (
          <AdminPanelTab onNotify={notify} />
        )}
      </main>

      {toolModalState && (
        <ToolFormModal
          mode={toolModalState.mode}
          initialTool={toolModalState.tool}
          onClose={() => setToolModalState(null)}
          onSuccess={(message) => notify("success", message)}
        />
      )}

      {borrowTool && (
        <BorrowRequestModal
          tool={borrowTool}
          onClose={() => setBorrowTool(null)}
          onSuccess={(message) => {
            notify("success", message);
            setRequestedTab("my_requests");
          }}
        />
      )}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed right-4 bottom-4 left-4 z-50 flex flex-col gap-2 sm:left-auto sm:w-full sm:max-w-sm"
        >
          {toasts.map((toast) => (
            <div
              key={toast.id}
              role={toast.kind === "error" ? "alert" : "status"}
              className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-md ${
                toast.kind === "error"
                  ? "border-brick/20 bg-brick-soft text-brick-ink"
                  : "border-pine/20 bg-surface text-ink"
              }`}
            >
              {toast.kind === "error" ? (
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-brick-ink"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-pine"
                  aria-hidden="true"
                />
              )}
              <span className="flex-1 leading-snug">{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-ink-muted hover:text-ink"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function LendLoopClient() {
  return (
    <>
      <AuthLoading>
        <FullPageLoading label="Checking sign-in status…" />
      </AuthLoading>
      <Unauthenticated>
        <PublicCatalog />
      </Unauthenticated>
      <Authenticated>
        <AuthenticatedWorkspace />
      </Authenticated>
    </>
  );
}
