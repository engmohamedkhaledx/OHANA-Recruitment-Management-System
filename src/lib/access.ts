import type { AppRole } from "@/lib/types";

export const ROLE_PAGES: Record<AppRole, readonly string[]> = {
	super_admin: ["/", "/applicants", "/interviews", "/departments", "/reports", "/team"],
	president: ["/", "/applicants", "/interviews", "/departments", "/reports", "/team"],
	vice_president: ["/", "/applicants", "/interviews", "/departments", "/reports"],
	hr: ["/", "/applicants", "/interviews", "/departments", "/reports"],
	department_head: ["/", "/applicants", "/interviews", "/departments"],
	interviewer: ["/", "/applicants", "/interviews", "/departments"],
};

export function canAccessPage(role: AppRole, pathname: string): boolean {
	return ROLE_PAGES[role].some((page) => page === "/" ? pathname === page : pathname === page || pathname.startsWith(`${page}/`));
}
