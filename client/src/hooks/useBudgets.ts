import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {ApiError, apiRequest} from "../api/client";
import type {
    Budget, 
    BudgetsResponse
} from "../types/budgets-type";

export function useBudgets(
    month: string,
    transactionsVersion = 0
) {
    const [budgets, setBudgets] = useState<Budget[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    const navigate = useNavigate();

    const reload = useCallback(() => {
        setRefreshKey((current) => current + 1);
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadBudgets() {
            setIsLoading(true);
            setError("");

            try{
                const response = await apiRequest(
                    `/api/budgets?month=${encodeURIComponent(month)}`,
                    {
                        signal: controller.signal
                    }
                );

                const data: BudgetsResponse = await response.json();

                if(!controller.signal.aborted) {
                    setBudgets(data.budgets);
                }
            } catch(error) {
                if(controller.signal.aborted) {
                    return;
                }

                if(error instanceof ApiError && error.status === 401) {
                    navigate("/login", {replace: true});
                    return;
                }

                setError("Could not load budgets. Please try again.");
            } finally {
                if(!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        }

        void loadBudgets();

        return () => {
            controller.abort();
        };
    }, [month, navigate, refreshKey, transactionsVersion]);

    return {
        budgets,
        isLoading,
        error,
        reload
    };
}