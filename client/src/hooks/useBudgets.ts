import { useCallback, useEffect, useState } from "react";
import {ApiError, apiRequest} from "../api/client";
import { useSessionExpired } from "./useSessionExpired";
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

    const handleSessionExpired = useSessionExpired();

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
                    handleSessionExpired();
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
    }, [month, handleSessionExpired, refreshKey, transactionsVersion]);

    return {
        budgets,
        isLoading,
        error,
        reload
    };
}