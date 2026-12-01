import {
    CalendarClock,
    ContactRound,
    Inbox,
    LayoutDashboard,
    MapPin,
    Package,
    Route,
    UserCog,
    UsersRound,
    type LucideIcon,
} from "lucide-react";
import { PERMISSIONS, type Permission } from "@/lib/auth/permissions";
import { hasAnyStaffPermission } from "@/lib/auth/policy";

export type AdminNavigationItem = {
    href: string;
    label: string;
    icon: LucideIcon;
    permissions: readonly Permission[];
};

export type AdminNavigationGroup = {
    label: string;
    items: readonly AdminNavigationItem[];
};

export const ADMIN_ACCOUNT_ACTIONS = {
    customerSite: { label: "Customer website", href: "/" },
    signOut: { label: "Sign out" },
} as const;

export const ADMIN_NAVIGATION: readonly AdminNavigationGroup[] = [
    {
        label: "Workspace",
        items: [
            { href: "/admin", label: "Overview", icon: LayoutDashboard, permissions: [] },
            { href: "/admin/inbox", label: "Inbox", icon: Inbox, permissions: [PERMISSIONS.conversationsRead] },
        ],
    },
    {
        label: "Sales",
        items: [
            { href: "/admin/leads", label: "Leads", icon: UsersRound, permissions: [PERMISSIONS.leadsRead] },
            { href: "/admin/follow-up", label: "Follow-ups", icon: CalendarClock, permissions: [PERMISSIONS.followUpsManage] },
        ],
    },
    {
        label: "Operations",
        items: [
            { href: "/admin/trips", label: "Trips", icon: Route, permissions: [PERMISSIONS.tripsRead, PERMISSIONS.tripsWrite] },
            { href: "/admin/clients", label: "Travel parties", icon: ContactRound, permissions: [PERMISSIONS.customersRead] },
            { href: "/admin/visas", label: "Visas", icon: MapPin, permissions: [PERMISSIONS.visasManage] },
        ],
    },
    {
        label: "Catalogue",
        items: [
            { href: "/admin/packages", label: "Packages", icon: Package, permissions: [PERMISSIONS.packagesManage] },
        ],
    },
    {
        label: "Administration",
        items: [
            { href: "/admin/agents", label: "Agents", icon: UserCog, permissions: [PERMISSIONS.agentsManage] },
        ],
    },
];

export function filterAdminNavigation(
    identity: { role: "admin" | "agent"; permissions: readonly string[] },
) {
    return ADMIN_NAVIGATION.map((group) => ({
        ...group,
        items: group.items.filter(
            (item) =>
                item.permissions.length === 0 ||
                hasAnyStaffPermission(
                    { authConfigured: true, identity },
                    item.permissions,
                ),
        ),
    })).filter((group) => group.items.length > 0);
}

export function isAdminRouteActive(pathname: string, href: string) {
    if (href === "/admin") return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
}

export function getAdminRouteLabel(pathname: string) {
    const matches = ADMIN_NAVIGATION.flatMap((group) => group.items)
        .filter((item) => isAdminRouteActive(pathname, item.href))
        .sort((left, right) => right.href.length - left.href.length);
    return matches[0]?.label ?? "Workspace";
}
