import express from "express";
import pool from "../db.js";
import requireAuth from "../middleware/requireAuth.js";

const router = express.Router();

const MAX_INTEGER = 2147483647;

type Goal = {
    id: number;
    name: string;
    targetCents: number;
    savedCents: number;
    targetDate: string | null;
};

type GoalBody = {
    name?: unknown;
    targetCents?: unknown;
    savedCents?: unknown;
    targetDate?: unknown;
};

const GOAL_COLUMNS = `
    id,
    name,
    target_cents AS "targetCents",
    saved_cents AS "savedCents",
    to_char(target_date, 'YYYY-MM-DD') AS "targetDate"`;

router.use(requireAuth);

function parseGoalId(rawId: unknown): number | null {
    if (typeof rawId !== "string" || !/^[1-9]\d*$/.test(rawId)) {
        return null;
    }

    const goalId = Number(rawId);

    if (!Number.isSafeInteger(goalId) || goalId > MAX_INTEGER) {
        return null;
    }

    return goalId;
}

function isValidCalendarDate(value: string): boolean {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    if (!match) {
        return false;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (year < 1 || month < 1 || month > 12 || day < 1) {
        return false;
    }

    const isLeapYear =
        (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const daysInMonth = [
        31, isLeapYear ? 29 : 28, 31, 30, 31, 30,
        31, 31, 30, 31, 30, 31
    ];

    return day <= daysInMonth[month - 1];
}

// Each validator returns an error message, or null when the value is valid.
function validateName(name: unknown): string | null {
    if (typeof name !== "string") {
        return "Name must be text.";
    }

    const cleanName = name.trim();

    if (cleanName.length < 1 || cleanName.length > 100) {
        return "Name must have 1-100 characters.";
    }

    return null;
}

function validateTargetCents(targetCents: unknown): string | null {
    if (
        typeof targetCents !== "number" ||
        !Number.isInteger(targetCents) ||
        targetCents <= 0 ||
        targetCents > MAX_INTEGER
    ) {
        return "Target amount must be a positive whole number of cents within the supported range.";
    }

    return null;
}

function validateSavedCents(savedCents: unknown): string | null {
    if (
        typeof savedCents !== "number" ||
        !Number.isInteger(savedCents) ||
        savedCents < 0 ||
        savedCents > MAX_INTEGER
    ) {
        return "Saved amount must be a non-negative whole number of cents within the supported range.";
    }

    return null;
}

function validateTargetDate(targetDate: unknown): string | null {
    if (targetDate === null) {
        return null;
    }

    if (typeof targetDate !== "string" || !isValidCalendarDate(targetDate)) {
        return "Target date must be a valid YYYY-MM-DD date or null.";
    }

    return null;
}

router.get("/", async function (request, response) {
    try {
        const result = await pool.query<Goal>(
            `SELECT ${GOAL_COLUMNS}
             FROM public.goals
             WHERE user_id = $1
             ORDER BY target_date ASC NULLS LAST, id ASC`,
            [request.session.userId]
        );

        return response.status(200).json({
            goals: result.rows
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error("Loading goals failed:", errorMessage);

        return response.status(500).json({
            message: "Could not load goals."
        });
    }
});

router.post("/", async function (request, response) {
    const body: GoalBody = request.body ?? {};
    const { name, targetCents } = body;
    const savedCents = body.savedCents === undefined ? 0 : body.savedCents;
    const targetDate = body.targetDate === undefined ? null : body.targetDate;

    const validationError =
        validateName(name) ??
        validateTargetCents(targetCents) ??
        validateSavedCents(savedCents) ??
        validateTargetDate(targetDate);

    if (validationError !== null) {
        return response.status(400).json({
            message: validationError
        });
    }

    try {
        const result = await pool.query<Goal>(
            `INSERT INTO public.goals (
                user_id,
                name,
                target_cents,
                saved_cents,
                target_date
             )
             VALUES ($1, $2, $3, $4, $5::date)
             RETURNING ${GOAL_COLUMNS}`,
            [
                request.session.userId,
                (name as string).trim(),
                targetCents,
                savedCents,
                targetDate
            ]
        );

        return response.status(201).json({
            goal: result.rows[0]
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error("Creating goal failed:", errorMessage);

        return response.status(500).json({
            message: "Could not create goal."
        });
    }
});

router.patch("/:id", async function (request, response) {
    const goalId = parseGoalId(request.params.id);

    if (goalId === null) {
        return response.status(400).json({
            message: "Invalid goal ID."
        });
    }

    const body: GoalBody = request.body ?? {};

    // Only fields that were sent are updated; omitted fields keep their values.
    // Column names come from this fixed list, values are always parameters.
    const setClauses: string[] = [];
    const values: unknown[] = [];

    function addChange(column: string, value: unknown, cast = ""): void {
        values.push(value);
        setClauses.push(`${column} = $${values.length}${cast}`);
    }

    if (body.name !== undefined) {
        const error = validateName(body.name);

        if (error !== null) {
            return response.status(400).json({ message: error });
        }

        addChange("name", (body.name as string).trim());
    }

    if (body.targetCents !== undefined) {
        const error = validateTargetCents(body.targetCents);

        if (error !== null) {
            return response.status(400).json({ message: error });
        }

        addChange("target_cents", body.targetCents);
    }

    if (body.savedCents !== undefined) {
        const error = validateSavedCents(body.savedCents);

        if (error !== null) {
            return response.status(400).json({ message: error });
        }

        addChange("saved_cents", body.savedCents);
    }

    if (body.targetDate !== undefined) {
        const error = validateTargetDate(body.targetDate);

        if (error !== null) {
            return response.status(400).json({ message: error });
        }

        addChange("target_date", body.targetDate, "::date");
    }

    if (setClauses.length === 0) {
        return response.status(400).json({
            message: "Provide at least one field to update."
        });
    }

    values.push(goalId);
    const idParam = values.length;
    values.push(request.session.userId);
    const userParam = values.length;

    try {
        const result = await pool.query<Goal>(
            `UPDATE public.goals
             SET ${setClauses.join(", ")}
             WHERE id = $${idParam} AND user_id = $${userParam}
             RETURNING ${GOAL_COLUMNS}`,
            values
        );

        if (result.rowCount === 0) {
            return response.status(404).json({
                message: "Goal not found."
            });
        }

        return response.status(200).json({
            goal: result.rows[0]
        });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error("Updating goal failed:", errorMessage);

        return response.status(500).json({
            message: "Could not update goal."
        });
    }
});

router.delete("/:id", async function (request, response) {
    const goalId = parseGoalId(request.params.id);

    if (goalId === null) {
        return response.status(400).json({
            message: "Invalid goal ID."
        });
    }

    try {
        const result = await pool.query(
            `DELETE FROM public.goals
             WHERE id = $1 AND user_id = $2`,
            [goalId, request.session.userId]
        );

        if (result.rowCount === 0) {
            return response.status(404).json({
                message: "Goal not found."
            });
        }

        return response.status(204).send();
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Unknown error";
        console.error("Deleting goal failed:", errorMessage);

        return response.status(500).json({
            message: "Could not delete goal."
        });
    }
});

export default router;