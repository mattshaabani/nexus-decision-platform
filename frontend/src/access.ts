import { createContext, useContext } from "react";
import type { Session } from "./identity";

export const Access = createContext<Session | null>(null);
export function useAccess() {
  const session = useContext(Access);
  if (!session) throw new Error("Missing access context");
  return {
    session,
    can: (scope: string) =>
      (session.development && session.scopes.includes("*")) ||
      session.scopes.includes(scope),
  };
}
