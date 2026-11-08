"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LayoutDashboard, Users, CalendarDays, Building2, BarChart3, LogOut, ShieldCheck, Menu, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase";
import { ROLE_PAGES } from "@/lib/access";
import type { AppRole } from "@/lib/types";

const nav = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/applicants", label: "Applicants", icon: Users },
  { href: "/interviews", label: "Interviews", icon: CalendarDays },
  { href: "/departments", label: "Departments", icon: Building2 },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/team", label: "Team & access", icon: ShieldCheck },
];

export default function Sidebar({ email, role }: { email: string; role: AppRole }) {
	const path = usePathname();
	const router = useRouter();
	const [mobileOpen, setMobileOpen] = useState(false);
	const [signingOut, setSigningOut] = useState(false);
	const [signOutError, setSignOutError] = useState("");

	useEffect(() => setMobileOpen(false), [path]);

	async function signOut() {
		setSigningOut(true);
		setSignOutError("");
		try {
			const { error } = await supabaseBrowser().auth.signOut();
			if (error) throw error;
			router.replace("/login");
			router.refresh();
		} catch (error) {
			setSignOutError(error instanceof Error ? error.message : "Unable to sign out. Please try again.");
			setSigningOut(false);
		}
	}

	function navigation() {
		return <nav aria-label="Workspace" className="space-y-1">
			{nav.filter(({ href }) => ROLE_PAGES[role].includes(href)).map(({ href, label, icon: Icon }) => <Link
				key={href}
				href={href}
				aria-current={path === href ? "page" : undefined}
				onClick={() => setMobileOpen(false)}
				className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${path === href ? "bg-[#8f172b] text-white" : "text-white/65 hover:bg-white/8 hover:text-white"}`}
			><Icon size={17} />{label}</Link>)}
		</nav>;
	}

	function accountActions() {
		return <div className="border-t border-white/10 pt-4">
			<div className="mb-3 px-3"><div className="truncate text-xs text-white/80">{email}</div><div className="mt-1 text-[10px] text-white/35">Signed in</div></div>
			{signOutError && <p role="alert" className="mb-2 break-words px-3 text-xs text-red-300">{signOutError}</p>}
			<button disabled={signingOut} onClick={() => void signOut()} className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm text-white/65 hover:bg-white/8 hover:text-white disabled:opacity-50">
				<LogOut size={17} />{signingOut ? "Signing out…" : "Sign out"}
			</button>
		</div>;
	}

	function brand() {
		return <div className="flex items-center gap-3 px-2 py-3">
			<div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#8f172b] font-black tracking-widest">O</div>
			<div><div className="font-bold tracking-[.18em]">OHANA</div><div className="text-[10px] tracking-[.16em] text-[#c8b68d]">RECRUITMENT 26/27</div></div>
		</div>;
	}

	return <>
		<aside className="hidden min-h-screen w-64 shrink-0 flex-col bg-[#171717] p-4 text-white lg:flex xl:p-5">
			<div className="mb-8">{brand()}</div>
			<div className="mb-3 px-3 text-[10px] uppercase tracking-[.2em] text-white/35">Workspace</div>
			{navigation()}
			<div className="mt-auto pt-6">{accountActions()}</div>
		</aside>

		<div className="sticky top-0 z-30 flex items-center justify-between border-b border-neutral-200 bg-[#171717] px-4 py-2 text-white lg:hidden">
			{brand()}
			<button
				type="button"
				aria-label={mobileOpen ? "Close navigation" : "Open navigation"}
				aria-expanded={mobileOpen}
				aria-controls="mobile-navigation"
				onClick={() => setMobileOpen(open => !open)}
				className="rounded-lg p-2 hover:bg-white/10"
			>{mobileOpen ? <X size={22} /> : <Menu size={22} />}</button>
		</div>

		{mobileOpen && <>
			<button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-40 bg-black/50 lg:hidden" />
			<aside id="mobile-navigation" className="fixed inset-y-0 left-0 z-50 flex w-80 max-w-[85vw] flex-col bg-[#171717] p-4 text-white shadow-2xl lg:hidden">
				<div className="mb-8 flex items-center justify-between">
					{brand()}
					<button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="rounded-lg p-2 hover:bg-white/10"><X size={20} /></button>
				</div>
				<div className="mb-3 px-3 text-[10px] uppercase tracking-[.2em] text-white/35">Workspace</div>
				{navigation()}
				<div className="mt-auto pt-6">{accountActions()}</div>
			</aside>
		</>}
	</>;
}
