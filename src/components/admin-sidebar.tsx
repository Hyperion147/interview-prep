"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
    CalendarClock,
    LayoutDashboard,
    MapPin,
    Package,
    Briefcase,
    UserCog,
    UsersRound,
    Plane,
    ExternalLink,
    Inbox,
    ContactRound,
    LogOut,
} from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { AuthSubmitButton } from "@/components/auth-submit-button";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { hasAnyStaffPermission } from "@/lib/auth/policy";

const workspace = [
    { href: "/admin", label: "Overview", icon: LayoutDashboard, permissions: [] },
    { href: "/admin/inbox", label: "Inbox", icon: Inbox, permissions: [PERMISSIONS.conversationsRead] },
    { href: "/admin/leads", label: "Leads", icon: UsersRound, permissions: [PERMISSIONS.leadsRead] },
    { href: "/admin/clients", label: "Travelers", icon: ContactRound, permissions: [PERMISSIONS.customersRead] },
    { href: "/admin/follow-up", label: "Follow-ups", icon: CalendarClock, permissions: [PERMISSIONS.followUpsManage] },
    { href: "/admin/trips", label: "Trips", icon: Briefcase, permissions: [PERMISSIONS.tripsRead, PERMISSIONS.tripsWrite] },
];
const operations = [
    { href: "/admin/visas", label: "Visas", icon: MapPin, permissions: [PERMISSIONS.visasManage] },
    { href: "/admin/packages", label: "Packages", icon: Package, permissions: [PERMISSIONS.packagesManage] },
    { href: "/admin/agents", label: "Agents", icon: UserCog, permissions: [PERMISSIONS.agentsManage] },
];

export function AdminSidebar({ role, permissions }: { role: "admin" | "agent"; permissions: string[] }) {
    const pathname = usePathname();
    const identity = { role, permissions };

    return (
        <aside className="flex flex-col border-b border-slate-200 bg-white lg:sticky lg:top-0 lg:h-dvh lg:border-r lg:border-b-0">
            <Link href="/admin" className="flex h-16 shrink-0 items-center gap-3 px-5">
                <div className="grid size-9 place-items-center rounded-lg bg-indigo-600 text-white">
                    <Plane className="size-4" aria-hidden="true" />
                </div>
                <div>
                    <p className="text-sm font-bold tracking-tight text-slate-950">
                        TravelDesk
                    </p>
                    <p className="text-xs capitalize text-slate-500">{role} workspace</p>
                </div>
            </Link>
            <nav
                aria-label="Admin navigation"
                className="flex gap-3 overflow-x-auto px-3 pb-3 lg:flex-1 lg:flex-col lg:gap-5 lg:pt-4"
            >
                {[{ label: "Workspace", items: workspace }, { label: "Operations", items: operations }].map((group) => (
                    <div key={group.label} className="flex gap-1 lg:block lg:space-y-1">
                    <p className="hidden px-3 pb-1 text-xs font-semibold text-slate-500 lg:block">{group.label}</p>
                    {group.items
                    .filter((item) => item.permissions.length === 0 || hasAnyStaffPermission(
                        { authConfigured: true, identity },
                        item.permissions as Permission[],
                    ))
                    .map((item) => {
                        const active =
                            item.href === "/admin"
                                ? pathname === "/admin"
                                : pathname === item.href || pathname.startsWith(item.href + "/");
                        return (
                            <Link
                                aria-current={active ? "page" : undefined}
                                className={`flex min-w-max items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
                                    active
                                        ? "bg-indigo-50 text-indigo-700"
                                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                                }`}
                                href={item.href}
                                key={item.href}
                            >
                                <item.icon className="size-4 shrink-0" aria-hidden="true" />
                                {item.label}
                            </Link>
                        );
                    })}
                    </div>
                ))}
            </nav>
            <div className="m-3 hidden space-y-1 lg:block"><Link href="/" className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"><ExternalLink className="size-4" aria-hidden="true" /> Customer site</Link><form action={signOut}><AuthSubmitButton pendingText="Signing out…" variant="ghost" className="w-full justify-start text-slate-500 hover:bg-rose-50 hover:text-rose-700"><LogOut className="size-4"/>Sign out</AuthSubmitButton></form></div>
        </aside>
    );
}
