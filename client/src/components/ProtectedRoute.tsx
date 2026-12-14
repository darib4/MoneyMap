import {Navigate, Outlet} from "react-router-dom";
import {useAuth} from "../hooks/useAuth";
import Button from "./ui/Button";

function ProtectedRoute() {
    const {status, error, reloadSession} = useAuth();

    if(status === "loading"){
        return (
            <p role="status" className="m-0 p-8 text-[#607286]">
                Checking your session...
            </p>
        );
    }

    if(status === error) {
        return(
            <div role="alert" className="flex flex-col items-start gap-4 p-8">
                <p className="m-0 text-red-700">
                    {error || "Could not check your session. Please try again."}
                </p>

                <Button onClick={reloadSession}>
                    Try again
                </Button>
            </div>
        );
    }

    if(status === "unauthenticated") {
        return <Navigate to="/login" replace/>;
    }

    return <Outlet/>;
}

export default ProtectedRoute;