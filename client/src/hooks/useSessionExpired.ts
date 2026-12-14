import { useCallback } from "react";
import {useNavigate} from "react-router-dom";
import {useAuth} from "./useAuth";

export function useSessionExpired() {
    const navigate = useNavigate();
    const {setCurrentUser} = useAuth();

    return useCallback(() => {
        setCurrentUser(null);
        navigate("/login", {replace: true});
    }, [navigate, setCurrentUser]);
}