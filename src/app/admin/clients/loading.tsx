import { Skeleton } from "@/components/ui/skeleton";
import { AdminPage } from "@/components/shared/admin-page";

export default function Loading() {
    return (
        <AdminPage title="Travel parties" variant="workspace" description="Loading travel-party workspace" contentClassName="px-6 py-4 sm:py-6">
            <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
                <Skeleton className="h-[620px]" />
                <Skeleton className="h-[620px]" />
            </div>
        </AdminPage>
    );
}
