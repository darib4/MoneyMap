import {useCallback, useEffect, useState} from "react";
import {ApiError, apiRequest} from "../api/client";
import { useSessionExpired } from "./useSessionExpired";
import type {
    Transaction,
    TransactionsResponse
} from "../types/transaction-types";

export function useTransactions(transactionsVersion = 0) {
    const [transactions, setTransactions] = useState<Transaction[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const [refreshKey, setRefreshKey] = useState(0);

    const handleSessionExpired = useSessionExpired();

    const reload = useCallback(() => {
        setRefreshKey((current) => current + 1);
    }, []);

    useEffect(() => {
        const controller = new AbortController();

        async function loadTransactions() {
            setIsLoading(true);
            setError("");

            try{
                const response = await apiRequest("/api/transactions",
                    {
                        signal: controller.signal
                    }
                );

                const data: TransactionsResponse = await response.json();

                if(!controller.signal.aborted){
                    setTransactions(data.transactions);
                }
            } catch (error) {
                if(controller.signal.aborted){
                    return;
                }

                if(error instanceof ApiError && error.status === 401){
                    handleSessionExpired();
                    return;
                }
                setError("Could not load transactions. Please refresh to try again.");
            } finally{
                if(!controller.signal.aborted){
                    setIsLoading(false);
                }
            }
        }

        void loadTransactions();

        return () => {
            controller.abort();
        };
    }, [handleSessionExpired, refreshKey, transactionsVersion]);

    return {
        transactions,
        isLoading,
        error,
        reload
    };
}