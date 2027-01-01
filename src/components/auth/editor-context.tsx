"use client";
import { createContext, useContext, useEffect } from "react";

const EditorContext = createContext(true);

/**
 * Makes "can this device edit?" available to client components, and sends the
 * visitor to the sign-in page if any change is attempted without signing in
 * (a safety net for any edit control that isn't hidden).
 */
export function EditorProvider({ isEditor, children }: { isEditor: boolean; children: React.ReactNode }) {
  useEffect(() => {
    if (isEditor) return;
    const originalFetch = window.fetch;
    window.fetch = async (...args) => {
      const res = await originalFetch(...args);
      if (res.status === 401) {
        const body = await res.clone().json().catch(() => null);
        if (body?.code === "AUTH_REQUIRED") {
          const next = window.location.pathname + window.location.search;
          window.location.href = `/login?next=${encodeURIComponent(next)}`;
        }
      }
      return res;
    };
    return () => {
      window.fetch = originalFetch;
    };
  }, [isEditor]);

  return <EditorContext.Provider value={isEditor}>{children}</EditorContext.Provider>;
}

/** True if this device may make changes. */
export function useEditor(): boolean {
  return useContext(EditorContext);
}

/** Renders its children only for signed-in devices. */
export function EditorOnly({ children }: { children: React.ReactNode }) {
  return useEditor() ? <>{children}</> : null;
}
