import {createContext} from "react";
export type AuthUser = {
    id: number;
    firstName: string;
    lastName: string;
    email: string;
};

export type AuthStatus = 
    | "loading"
    | "authenticated"
    | "unauthenticated"
    | "error";

type AuthContextValue = {
    user: AuthUser | null;
    status: AuthStatus;
    error: string;
    setCurrentUser: (user: AuthUser | null) => void;
    reloadSession: () => void;
};

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);