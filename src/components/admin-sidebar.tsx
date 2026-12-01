"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ExternalLink, LogOut, Plane } from "lucide-react";
import { signOut } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbPage,
    BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarRail,
    SidebarTrigger,
    useSidebar,
} from "@/components/ui/sidebar";
import {
    ADMIN_ACCOUNT_ACTIONS,
    filterAdminNavigation,
    getAdminRouteLabel,
    isAdminRouteActive,
} from "@/lib/crm/admin-navigation";

export type AdminShellIdentity = {
    role: "admin" | "agent";
    permissions: string[];
    accountLabel: string;
};

function AccountMenu({ identity, sidebar = false }: { identity: AdminShellIdentity; sidebar?: boolean }) {
    const initial = identity.accountLabel.trim().charAt(0).toUpperCase() || "S";
    const triggerContent = (
        <>
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-primary/10 text-xs font-semibold text-primary">
                {initial}
            </span>
            <span className="min-w-0 flex-1 text-left group-data-[collapsible=icon]:hidden">
                <span className="block truncate text-xs font-medium">{identity.accountLabel}</span>
                <span className="block text-[0.6875rem] capitalize text-muted-foreground">{identity.role} access</span>
            </span>
        </>
    );

    return (
        <DropdownMenu>
                {sidebar ? (
                    <DropdownMenuTrigger
                        nativeButton
                        render={<SidebarMenuButton size="lg" aria-label="Open account controls" />}
                    >
                        {triggerContent}
                    </DropdownMenuTrigger>
                ) : (
                    <DropdownMenuTrigger
                        nativeButton
                        render={<Button variant="ghost" size="icon" aria-label="Open account controls" />}
                    >
                        <span className="grid size-7 place-items-center rounded-md bg-primary/10 text-xs font-semibold text-primary">{initial}</span>
                    </DropdownMenuTrigger>
                )}
                <DropdownMenuContent align="end" sideOffset={8} className="w-56">
                    <DropdownMenuGroup>
                        <DropdownMenuLabel className="space-y-0.5 px-2 py-1.5">
                            <span className="block truncate text-foreground">{identity.accountLabel}</span>
                            <span className="block text-[0.6875rem] font-normal capitalize">{identity.role} workspace</span>
                        </DropdownMenuLabel>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem nativeButton={false} render={<Link href={ADMIN_ACCOUNT_ACTIONS.customerSite.href} />}>
                        <ExternalLink aria-hidden="true" />
                        {ADMIN_ACCOUNT_ACTIONS.customerSite.label}
                    </DropdownMenuItem>
                    <form action={signOut}>
                        <DropdownMenuItem nativeButton variant="destructive" render={<button type="submit" />}>
                            <LogOut aria-hidden="true" />
                            {ADMIN_ACCOUNT_ACTIONS.signOut.label}
                        </DropdownMenuItem>
                    </form>
                </DropdownMenuContent>
        </DropdownMenu>
    );
}

export function AdminSidebar({ identity }: { identity: AdminShellIdentity }) {
    const pathname = usePathname();
    const groups = filterAdminNavigation(identity);
    const { isMobile, setOpenMobile } = useSidebar();
    const closeMobileNavigation = () => {
        if (isMobile) setOpenMobile(false);
    };

    return (
        <Sidebar collapsible="icon" aria-label="Administrative navigation">
            <SidebarHeader className="border-b border-sidebar-border p-2">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton
                            size="lg"
                            tooltip="TravelDesk overview"
                            isActive={pathname === "/admin"}
                            render={<Link href="/admin" onClick={closeMobileNavigation} />}
                        >
                            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground">
                                <Plane className="size-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0 group-data-[collapsible=icon]:hidden">
                                <span className="block truncate font-semibold tracking-tight">TravelDesk</span>
                                <span className="block truncate text-[0.6875rem] capitalize text-muted-foreground">{identity.role} workspace</span>
                            </span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent>
                <nav aria-label="Admin navigation">
                    {groups.map((group) => (
                        <SidebarGroup key={group.label}>
                            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                            <SidebarGroupContent>
                                <SidebarMenu>
                                    {group.items.map((item) => {
                                        const active = isAdminRouteActive(pathname, item.href);
                                        return (
                                            <SidebarMenuItem key={item.href}>
                                                <SidebarMenuButton
                                                    isActive={active}
                                                    tooltip={item.label}
                                                    render={<Link href={item.href} aria-current={active ? "page" : undefined} onClick={closeMobileNavigation} />}
                                                >
                                                    <item.icon aria-hidden="true" />
                                                    <span>{item.label}</span>
                                                </SidebarMenuButton>
                                            </SidebarMenuItem>
                                        );
                                    })}
                                </SidebarMenu>
                            </SidebarGroupContent>
                        </SidebarGroup>
                    ))}
                </nav>
            </SidebarContent>

            <SidebarFooter className="border-t border-sidebar-border">
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton tooltip={ADMIN_ACCOUNT_ACTIONS.customerSite.label} render={<Link href={ADMIN_ACCOUNT_ACTIONS.customerSite.href} onClick={closeMobileNavigation} />}>
                            <ExternalLink aria-hidden="true" />
                            <span>{ADMIN_ACCOUNT_ACTIONS.customerSite.label}</span>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                    <SidebarMenuItem>
                        <AccountMenu identity={identity} sidebar />
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}

export function AdminWorkspaceBar({ identity }: { identity: AdminShellIdentity }) {
    const pathname = usePathname();
    const label = getAdminRouteLabel(pathname);

    return (
        <header className="sticky top-0 z-20 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur supports-[backdrop-filter]:bg-background/85 sm:px-4">
            <SidebarTrigger aria-label="Toggle workspace navigation" />
            <div className="h-4 w-px bg-border" aria-hidden="true" />
            <Breadcrumb className="min-w-0 flex-1">
                <BreadcrumbList className="flex-nowrap text-sm">
                    <BreadcrumbItem className="hidden sm:inline-flex">
                        <BreadcrumbLink render={<Link href="/admin" />}>TravelDesk</BreadcrumbLink>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator className="hidden sm:list-item" />
                    <BreadcrumbItem className="min-w-0">
                        <BreadcrumbPage className="truncate font-medium">{label}</BreadcrumbPage>
                    </BreadcrumbItem>
                </BreadcrumbList>
            </Breadcrumb>
            <AccountMenu identity={identity} />
        </header>
    );
}
