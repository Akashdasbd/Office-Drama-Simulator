"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Award,
  LayoutDashboard,
  Medal,
  PartyPopper,
  Users,
  Bell,
  Settings,
  LogOut,
  Building2,
  CalendarClock,
  Network,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/cn";
import { useAuthStore, activeMembership } from "@/lib/auth-store";
import { useAuth } from "@/lib/use-auth";
import { useState } from "react";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

function useOrgPath(pathname: string): string {
  const match = /^\/organizations\/([^/]+)/.exec(pathname);
  return match ? `/organizations/${match[1]}` : "/organizations";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const orgPath = useOrgPath(pathname);
  const { logout } = useAuth();
  const { user, memberships, setActiveOrganization, activeOrganizationId } = useAuthStore();
  const membership = activeMembership({ memberships, activeOrganizationId });
  const [orgOpen, setOrgOpen] = useState(false);

  const nav: NavItem[] = [
    { href: `${orgPath}/dashboard`, label: "Dashboard", icon: LayoutDashboard },
    { href: `${orgPath}/awards`, label: "Awards", icon: Award },
    { href: `${orgPath}/rounds`, label: "Rounds", icon: CalendarClock },
    { href: `${orgPath}/nominations`, label: "Nominations", icon: PartyPopper },
    { href: `${orgPath}/leaderboard`, label: "Leaderboard", icon: Medal },
    { href: `${orgPath}/members`, label: "Employees", icon: Users },
    { href: `${orgPath}/departments`, label: "Departments", icon: Network },
    { href: `${orgPath}/notifications`, label: "Notifications", icon: Bell },
    { href: `${orgPath}/settings`, label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50">
      <aside className="fixed inset-y-0 left-0 z-20 w-60 border-r border-slate-200 bg-white">
        <div className="flex h-full flex-col">
          <Link href="/" className="flex items-center gap-2 px-5 py-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-600 text-white">
              <Medal className="h-5 w-5" />
            </span>
            <span className="text-sm font-bold text-slate-900">Office Drama</span>
          </Link>

          <div className="relative mx-3 mb-2">
            <button
              type="button"
              onClick={() => setOrgOpen((v) => !v)}
              className="flex w-full items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left"
            >
              <Building2 className="h-4 w-4 text-violet-600" />
              <span className="flex-1 truncate text-sm font-medium text-slate-800">
                {membership?.organizationName ?? "Select org"}
              </span>
            </button>
            {orgOpen ? (
              <div className="absolute z-10 mt-1 w-full rounded-xl border border-slate-200 bg-white p-1 shadow-lg">
                {memberships.map((m) => (
                  <button
                    key={m.organizationId}
                    type="button"
                    onClick={() => {
                      setActiveOrganization(m.organizationId);
                      setOrgOpen(false);
                    }}
                    className={cn(
                      "flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm",
                      m.organizationId === membership?.organizationId
                        ? "bg-violet-50 text-violet-800"
                        : "text-slate-700 hover:bg-slate-50",
                    )}
                  >
                    <span className="truncate">{m.organizationName}</span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <nav className="flex-1 space-y-1 px-3 py-2">
            {nav.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    active ? "bg-violet-600 text-white" : "text-slate-600 hover:bg-slate-100",
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-slate-200 px-3 py-3">
            <div className="flex items-center gap-3 px-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-700">
                {(user?.name ?? "?").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{user?.name}</p>
                <p className="truncate text-xs text-slate-400">{user?.email}</p>
              </div>
              <button type="button" onClick={() => void logout()} className="text-slate-400 hover:text-rose-600">
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="pl-60">
        <div className="flex min-h-screen flex-col">{children}</div>
      </div>
    </div>
  );
}
