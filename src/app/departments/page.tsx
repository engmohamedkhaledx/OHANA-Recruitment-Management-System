"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { supabaseBrowser } from "@/lib/supabase";
import type { AppRole, DepartmentDecision } from "@/lib/types";

type Department = { id: string; name: string };
type Applicant = {
	preferred_department: string | null;
	preferred_department_status: DepartmentDecision;
	second_choice_department: string | null;
	second_choice_department_status: DepartmentDecision;
};
type DepartmentSummary = Department & {
	applicants: number;
	firstChoice: number;
	secondChoice: number;
	accepted: number;
};

export default function DepartmentsPage() {
	const [departments, setDepartments] = useState<DepartmentSummary[]>([]);
	const [totalApplicants, setTotalApplicants] = useState(0);
	const [role, setRole] = useState<AppRole | null>(null);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		async function loadDepartments() {
			setLoading(true);
			setError("");
			try {
				const db = supabaseBrowser();
				const { data: { user }, error: authError } = await db.auth.getUser();
				if (authError) throw new Error(authError.message);
				if (!user) throw new Error("Sign in to view department information.");

				const { data: profile, error: profileError } = await db
					.from("profiles")
					.select("role,department_id,is_active")
					.eq("id", user.id)
					.maybeSingle();
				if (profileError) throw new Error(profileError.message);
				if (!profile?.is_active || !profile.role) throw new Error("Your active account role could not be verified.");

				const [departmentResult, applicantResult] = await Promise.all([
					db.from("departments").select("id,name").eq("is_active", true).order("name"),
					db.from("applicants").select("preferred_department,preferred_department_status,second_choice_department,second_choice_department_status"),
				]);
				if (departmentResult.error) throw new Error(departmentResult.error.message);
				if (applicantResult.error) throw new Error(applicantResult.error.message);

				const allDepartments = departmentResult.data ?? [];
				const visibleDepartments = profile.role === "department_head"
					? allDepartments.filter((department) => department.id === profile.department_id)
					: allDepartments;
				const applicants = applicantResult.data ?? [];

				setRole(profile.role as AppRole);
				setTotalApplicants(applicants.length);
				setDepartments(visibleDepartments.map((department) => {
					const matchingApplicants = applicants.filter((applicant) =>
						applicant.preferred_department === department.name ||
						applicant.second_choice_department === department.name
					);
					return {
						...department,
						applicants: matchingApplicants.length,
						firstChoice: matchingApplicants.filter((applicant) => applicant.preferred_department === department.name).length,
						secondChoice: matchingApplicants.filter((applicant) =>
							applicant.preferred_department !== department.name &&
							applicant.second_choice_department === department.name
						).length,
						accepted: matchingApplicants.filter((applicant) =>
							(applicant.preferred_department === department.name && applicant.preferred_department_status === "accepted") ||
							(applicant.second_choice_department === department.name && applicant.second_choice_department_status === "accepted")
						).length,
					};
				}));
			} catch (loadError) {
				setError(loadError instanceof Error ? loadError.message : "Unable to load department information.");
			} finally {
				setLoading(false);
			}
		}

		void loadDepartments();
	}, []);

	return <AppShell>
		<div className="mb-6 sm:mb-7">
			<p className="mb-2 text-xs font-bold tracking-[.2em] text-[#8f172b]">WORKSPACE</p>
			<h1 className="text-2xl font-semibold sm:text-3xl">Departments</h1>
			<p className="mt-2 text-sm text-neutral-500">
				{role === "department_head" ? "Applicants and first-choice demand for your department." : "Applicant demand and recruitment progress by department."}
			</p>
		</div>

		{error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}

		<div className="mb-5 grid gap-3 sm:grid-cols-2 sm:gap-4">
			<div className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-5">
				<p className="text-sm text-neutral-500">Applicants visible to your account</p>
				<p className="mt-2 text-3xl font-semibold">{loading ? "—" : totalApplicants}</p>
			</div>
			<div className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-5">
				<p className="text-sm text-neutral-500">{role === "department_head" ? "Your department" : "Active departments"}</p>
				<p className="mt-2 text-3xl font-semibold">{loading ? "—" : departments.length}</p>
			</div>
		</div>

		{loading ? <p className="rounded-2xl border border-[#ece8e5] bg-white p-8 text-center text-sm text-neutral-500">Loading department data…</p>
			: departments.length === 0 && !error ? <p className="rounded-2xl border border-[#ece8e5] bg-white p-8 text-center text-sm text-neutral-500">
				{role === "department_head" ? "No active department is assigned to your account. Contact the system administrator." : "No active departments found."}
			</p>
				: <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
					{departments.map((department) => <article key={department.id} className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-5">
						<div className="flex items-start justify-between gap-3">
							<h2 className="min-w-0 break-words font-semibold">{department.name}</h2>
							<span className="shrink-0 rounded-full bg-[#f8eef0] px-2.5 py-1 text-xs font-semibold text-[#8f172b]">{department.applicants} applicants</span>
						</div>
						<div className="mt-5 grid grid-cols-3 gap-2 border-t border-neutral-100 pt-4 text-center">
							<div><p className="text-lg font-semibold">{department.firstChoice}</p><p className="text-[11px] text-neutral-500">1st choice</p></div>
							<div><p className="text-lg font-semibold">{department.secondChoice}</p><p className="text-[11px] text-neutral-500">2nd choice</p></div>
							<div><p className="text-lg font-semibold">{department.accepted}</p><p className="text-[11px] text-neutral-500">Accepted</p></div>
						</div>
					</article>)}
				</div>}
		<p className="mt-4 text-xs text-neutral-500">Counts reflect applications visible to your role under the database access policies. Applicants choosing two departments may appear in both department totals.</p>
	</AppShell>;
}
