import { createContext } from "react";

// Value: { user, status, sessionExpired, login, register, logout, retry }
// status: "loading" | "authenticated" | "anonymous" | "offline"
export const AuthContext = createContext(null);
