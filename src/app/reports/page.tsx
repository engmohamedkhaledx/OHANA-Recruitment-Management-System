"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { supabaseBrowser } from "@/lib/supabase";
import { STATUS_LABELS, type ApplicantStatus } from "@/lib/types";

const interviewStatusLabels: Record<string, string> = {
	scheduled: "Scheduled",
	in_progress: "In progress",
	completed: "Completed",
	cancelled: "Cancelled",
	no_show: "No show",
};

const recommendationLabels: Record<string, string> = {
	strongly_recommended: "Strongly recommended",
	recommended: "Recommended",
	maybe: "Maybe",
	not_recommended: "Not recommended",
};

const scoreFields = ["communication", "teamwork", "problem_solving", "commitment", "creativity", "department_knowledge"] as const;
type ApplicantRow = {
	status: ApplicantStatus;
	preferred_department: string | null;
	preferred_department_status: "pending" | "accepted" | "rejected";
	second_choice_department: string | null;
	second_choice_department_status: "pending" | "accepted" | "rejected";
};
type EvaluationRow = {
	recommendation: keyof typeof recommendationLabels;
	communication: number;
	teamwork: number;
	problem_solving: number;
	commitment: number;
	creativity: number;
	department_knowledge: number;
};

function BarList({ items, colors = false }: { items: { label: string; value: number }[]; colors?: boolean }) {
	const max = Math.max(1, ...items.map((item) => item.value));
	return <div className="space-y-4">
		{items.map((item, index) => <div key={item.label}>
			<div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
				<span className="min-w-0 break-words text-neutral-600">{item.label}</span>
				<span className="shrink-0 font-semibold">{item.value}</span>
			</div>
			<div className="h-2 overflow-hidden rounded-full bg-neutral-100">
				<div className={`h-full rounded-full ${colors ? ["bg-[#8f172b]", "bg-[#b89452]", "bg-[#747474]", "bg-[#c7a6ad]"][index % 4] : "bg-[#8f172b]"}`} style={{ width: `${(item.value / max) * 100}%` }} />
			</div>
		</div>)}
	</div>;
}

export default function ReportsPage() {
	const [applicants, setApplicants] = useState<ApplicantRow[]>([]);
	const [interviews, setInterviews] = useState<{ status: string }[]>([]);
	const [evaluations, setEvaluations] = useState<EvaluationRow[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");

	useEffect(() => {
		async function loadReports() {
			setLoading(true);
			setError("");
			try {
				const db = supabaseBrowser();
				const { data: { user }, error: authError } = await db.auth.getUser();
				if (authError) throw new Error(authError.message);
				if (!user) throw new Error("Sign in to view recruitment reports.");
				const { data: profile, error: profileError } = await db.from("profiles")
					.select("role,is_active")
					.eq("id", user.id)
					.maybeSingle();
				if (profileError) throw new Error(profileError.message);
				if (!profile?.is_active || !["super_admin", "president", "vice_president", "hr"].includes(profile.role)) {
					throw new Error("Your account is not permitted to view recruitment reports.");
				}

				const [applicantResult, interviewResult, evaluationResult] = await Promise.all([
					db.from("applicants").select("status,preferred_department,preferred_department_status,second_choice_department,second_choice_department_status"),
					db.from("interviews").select("status"),
					db.from("evaluations").select("recommendation,communication,teamwork,problem_solving,commitment,creativity,department_knowledge"),
				]);
				if (applicantResult.error) throw new Error(applicantResult.error.message);
				if (interviewResult.error) throw new Error(interviewResult.error.message);
				if (evaluationResult.error) throw new Error(evaluationResult.error.message);

				setApplicants(applicantResult.data ?? []);
				setInterviews(interviewResult.data ?? []);
				setEvaluations((evaluationResult.data ?? []) as EvaluationRow[]);
			} catch (loadError) {
				setError(loadError instanceof Error ? loadError.message : "Unable to load recruitment reports.");
			} finally {
				setLoading(false);
			}
		}

		void loadReports();
	}, []);

	const statusCounts = applicants.reduce<Record<string, number>>((counts, applicant) => {
		counts[applicant.status] = (counts[applicant.status] ?? 0) + 1;
		return counts;
	}, {});
	const interviewCounts = interviews.reduce<Record<string, number>>((counts, interview) => {
		counts[interview.status] = (counts[interview.status] ?? 0) + 1;
		return counts;
	}, {});
	const recommendationCounts = evaluations.reduce<Record<string, number>>((counts, evaluation) => {
		counts[evaluation.recommendation] = (counts[evaluation.recommendation] ?? 0) + 1;
		return counts;
	}, {});
	const departmentCounts = applicants.reduce<Record<string, { first: number; second: number }>>((counts, applicant) => {
		if (applicant.preferred_department) {
			counts[applicant.preferred_department] ??= { first: 0, second: 0 };
			counts[applicant.preferred_department].first++;
		}
		if (applicant.second_choice_department && applicant.second_choice_department !== applicant.preferred_department) {
			counts[applicant.second_choice_department] ??= { first: 0, second: 0 };
			counts[applicant.second_choice_department].second++;
		}
		return counts;
	}, {});
	const accepted = statusCounts.accepted ?? 0;
	const acceptedDepartments = applicants.reduce((count, applicant) =>
		count
		+ Number(Boolean(applicant.preferred_department) && applicant.preferred_department_status === "accepted")
		+ Number(Boolean(applicant.second_choice_department)
			&& applicant.second_choice_department !== applicant.preferred_department
			&& applicant.second_choice_department_status === "accepted"),
	0);
	const averageScore = evaluations.length
		? evaluations.reduce((total, evaluation) => total + scoreFields.reduce((sum, field) => sum + evaluation[field], 0), 0) / (evaluations.length * scoreFields.length)
		: 0;
	const applicantStatusItems = (Object.entries(STATUS_LABELS) as [ApplicantStatus, string][])
		.map(([status, label]) => ({ label, value: statusCounts[status] ?? 0 }));
	const interviewStatusItems = Object.entries(interviewStatusLabels)
		.map(([status, label]) => ({ label, value: interviewCounts[status] ?? 0 }));
	const departmentItems = Object.entries(departmentCounts)
		.map(([label, counts]) => ({ label, value: counts.first + counts.second }))
		.sort((a, b) => b.value - a.value);
	const recommendationItems = Object.entries(recommendationLabels)
		.map(([recommendation, label]) => ({ label, value: recommendationCounts[recommendation] ?? 0 }));

	return <AppShell>
		<div className="mb-6 sm:mb-7">
			<p className="mb-2 text-xs font-bold tracking-[.2em] text-[#8f172b]">WORKSPACE</p>
			<h1 className="text-2xl font-semibold sm:text-3xl">Reports</h1>
			<p className="mt-2 text-sm text-neutral-500">Recruitment funnel, interview progress, department demand and panel evaluations.</p>
		</div>

		{error && <p role="alert" className="mb-5 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</p>}
		{loading ? <p className="rounded-2xl border border-[#ece8e5] bg-white p-8 text-center text-sm text-neutral-500">Loading recruitment reports…</p> : <>
			<div className="mb-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-5 sm:gap-4">
				{[
					{ label: "Applicants", value: applicants.length },
					{ label: "Interviews", value: interviews.length },
					{ label: "Accepted applicants", value: accepted },
					{ label: "Accepted departments", value: acceptedDepartments },
					{ label: "Average evaluation", value: evaluations.length ? `${averageScore.toFixed(1)} / 10` : "—" },
				].map((metric) => <article key={metric.label} className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-5">
					<p className="text-sm text-neutral-500">{metric.label}</p>
					<p className="mt-2 text-3xl font-semibold">{metric.value}</p>
				</article>)}
			</div>

			<div className="grid gap-4 xl:grid-cols-2">
				<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
					<h2 className="mb-5 font-semibold">Applicant pipeline</h2>
					{applicants.length ? <BarList items={applicantStatusItems} /> : <p className="text-sm text-neutral-500">No applicant records are available.</p>}
				</section>
				<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
					<h2 className="mb-5 font-semibold">Interview progress</h2>
					{interviews.length ? <BarList items={interviewStatusItems} colors /> : <p className="text-sm text-neutral-500">No interview records are available.</p>}
				</section>
				<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
					<h2 className="mb-5 font-semibold">Department demand</h2>
					{departmentItems.length ? <BarList items={departmentItems} /> : <p className="text-sm text-neutral-500">No department preferences are available.</p>}
					<p className="mt-4 text-xs text-neutral-500">Counts represent first- and second-choice preferences; each application is counted once per department.</p>
				</section>
				<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
					<h2 className="mb-5 font-semibold">Panel recommendations</h2>
					{evaluations.length ? <BarList items={recommendationItems} colors /> : <p className="text-sm text-neutral-500">No panel evaluations are available.</p>}
					{evaluations.length > 0 && <p className="mt-4 text-xs text-neutral-500">Average score across {evaluations.length} evaluations and {scoreFields.length} criteria.</p>}
				</section>
			</div>
			<p className="mt-4 text-xs text-neutral-500">Report totals include only records your account is allowed to access under Supabase policies.</p>
		</>}
	</AppShell>;
}
