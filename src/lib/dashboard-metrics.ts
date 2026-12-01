export type DashboardLead = {
    status: string;
    estimatedValue: string | number | null;
};

export type DashboardTask = {
    status: string;
    category: string;
    scheduledAt: Date;
};

const closedLeadStatuses = new Set(["won", "lost"]);

export function summarizeLeadPipeline(rows: DashboardLead[]) {
    const active = rows.filter((row) => !closedLeadStatuses.has(row.status));
    return {
        active,
        estimatedOpenValue: active.reduce(
            (sum, row) => sum + Number(row.estimatedValue ?? 0),
            0,
        ),
    };
}

export function summarizeOutstandingTasks<T extends DashboardTask>(rows: T[], now: Date) {
    const startOfToday = new Date(now);
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setDate(endOfToday.getDate() + 1);
    const weekAhead = new Date(startOfToday);
    weekAhead.setDate(weekAhead.getDate() + 7);
    const scheduled = rows.filter((row) => row.status === "scheduled");
    return {
        scheduled,
        overdue: scheduled.filter((row) => row.scheduledAt < startOfToday),
        dueToday: scheduled.filter(
            (row) =>
                row.scheduledAt >= startOfToday &&
                row.scheduledAt < endOfToday,
        ),
        upcomingSevenDays: scheduled.filter(
            (row) =>
                row.scheduledAt >= startOfToday &&
                row.scheduledAt < weekAhead,
        ),
        sales: scheduled.filter((row) => row.category === "sales"),
        operations: scheduled.filter((row) => row.category === "operations"),
    };
}
