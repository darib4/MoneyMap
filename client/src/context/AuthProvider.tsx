import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {ApiError, apiRequest} from "../api/client";
import {AuthContext} from "./auth-context";
import type { AuthStatus, AuthUser } from "./auth-context";


type AuthProviderProps = {
    children: ReactNode;
};

type ProfileResponse = {
    user: AuthUser;
};

function AuthProvider({children}: AuthProviderProps) {
    const [user, setUser] = useState<AuthUser | null>(null);
    const [status, setStatus] = useState<AuthStatus>("loading");
    const [error, setError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    const requestRef = useRef<AbortController | null>(null);

    const setCurrentUser = useCallback(
        (currentUser: AuthUser | null) => {
            requestRef.current?.abort();

            setUser(currentUser);
            setError("");
            setStatus(currentUser
                ? "authenticated"
                : "unauthenticated"
            );
        }, []
    );

    const reloadSession = useCallback(() => {
        setRefreshKey((current) => current + 1);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        requestRef.current = controller;

        async function checkSession() {
            setStatus("loading");
            setError("");
            setUser(null);

            try {
                const response = await apiRequest(
                    "/api/auth/me",
                    {
                        signal: controller.signal
                    }
                );

                const data: ProfileResponse = await response.json();

                if(!controller.signal.aborted) {
                    setUser(data.user);
                    setStatus("authenticated");
                }
            } catch (error) {
                if(controller.signal.aborted){
                    return;
                }

                if(error instanceof ApiError && error.status === 401) {
                    setStatus("unauthenticated");
                    return;
                }

                setError("Could not check your session. Please try again.");
                setStatus("error");
            }
        }

        void checkSession();

        return () => {
            controller.abort();
        };
    }, [refreshKey]);

    return(
        <AuthContext.Provider
            value={{
                user,
                status,
                error,
                setCurrentUser,
                reloadSession
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export default AuthProvider;