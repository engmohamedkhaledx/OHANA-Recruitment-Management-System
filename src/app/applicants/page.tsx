"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import { supabaseBrowser } from "@/lib/supabase";
import { ApplicantStatus, DepartmentDecision, DEPARTMENT_DECISION_LABELS } from "@/lib/types";
import { Search, Download, RefreshCw, CalendarPlus, UserPlus, X } from "lucide-react";

type Applicant = {
	id: string;
	application_id: string | null;
	full_name: string;
	email: string | null;
	phone: string | null;
	university_id: string | null;
	faculty: string | null;
	level: string | null;
	preferred_department: string | null;
	second_choice_department: string | null;
	preferred_department_status: DepartmentDecision;
	second_choice_department_status: DepartmentDecision;
	status: ApplicantStatus;
	created_at: string;
};

type ApplicantDraft = {
	full_name: string;
	email: string;
	phone: string;
	university_id: string;
	faculty: string;
	level: string;
	preferred_department: string;
	second_choice_department: string;
	previous_experience: string;
	why_join: string;
};

const emptyDraft: ApplicantDraft = {
	full_name: "",
	email: "",
	phone: "",
	university_id: "",
	faculty: "",
	level: "",
	preferred_department: "",
	second_choice_department: "",
	previous_experience: "",
	why_join: "",
};
const decisions = Object.entries(DEPARTMENT_DECISION_LABELS) as [DepartmentDecision, string][];
const inputClass = "w-full rounded-xl border border-neutral-200 px-3 py-2.5 text-sm outline-none focus:border-[#8f172b]";

export default function Applicants() {
	const [items, setItems] = useState<Applicant[]>([]);
	const [query, setQuery] = useState("");
	const [decision, setDecision] = useState<DepartmentDecision | "all">("all");
	const [department, setDepartment] = useState("all");
	const [canManage, setCanManage] = useState(false);
	const [isSuperAdmin, setIsSuperAdmin] = useState(false);
	const [availableDepartments, setAvailableDepartments] = useState<string[]>([]);
	const [showAddForm, setShowAddForm] = useState(false);
	const [draft, setDraft] = useState<ApplicantDraft>(emptyDraft);
	const [saving, setSaving] = useState(false);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");

	async function load() {
		setLoading(true);
		setError("");
		setCanManage(false);
		setIsSuperAdmin(false);
		try {
			const db = supabaseBrowser();
			const { data, error: applicantsError } = await db.from("applicants").select("*").order("created_at", { ascending: false });
			if (applicantsError) {
				setError(applicantsError.message);
				return;
			}
			setItems((data || []) as Applicant[]);

			const { data: { user } } = await db.auth.getUser();
			if (!user) {
				setCanManage(false);
				setIsSuperAdmin(false);
				setAvailableDepartments([]);
				return;
			}

			const { data: profile, error: profileError } = await db.from("profiles").select("role,is_active").eq("id", user.id).maybeSingle();
			if (profileError) throw new Error(profileError.message);
			const activeRole = profile?.is_active ? profile.role : null;
			setCanManage(Boolean(activeRole && ["super_admin", "president", "vice_president", "hr"].includes(activeRole)));
			setIsSuperAdmin(activeRole === "super_admin");

			if (activeRole === "super_admin") {
				const { data: departmentData, error: departmentError } = await db.from("departments").select("name").eq("is_active", true).order("name");
				if (departmentError) throw new Error(departmentError.message);
				setAvailableDepartments((departmentData || []).map(item => item.name));
			} else {
				setAvailableDepartments([]);
			}
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "Unable to load applicants.");
		} finally {
			setLoading(false);
		}
	}

	useEffect(() => { void load(); }, []);

	async function addApplicant(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		setError("");
		setMessage("");
		try {
			const response = await fetch("/api/admin/applicants", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify(draft),
			});
			const result = await response.json();
			if (!response.ok) throw new Error(result.error || "Unable to add applicant.");
			setDraft(emptyDraft);
			setShowAddForm(false);
			setMessage("Applicant added successfully.");
			await load();
		} catch (saveError) {
			setError(saveError instanceof Error ? saveError.message : "Unable to add applicant.");
		} finally {
			setSaving(false);
		}
	}

	const departments = useMemo(
		() => Array.from(new Set(items.flatMap(applicant => [applicant.preferred_department, applicant.second_choice_department]
			.filter((value): value is string => Boolean(value?.trim()))))).sort((a, b) => a.localeCompare(b)),
		[items],
	);
	const filtered = useMemo(() => items.filter(applicant =>
		(decision === "all"
			|| (Boolean(applicant.preferred_department) && applicant.preferred_department_status === decision)
			|| (Boolean(applicant.second_choice_department) && applicant.second_choice_department_status === decision))
		&& (department === "all" || applicant.preferred_department === department || applicant.second_choice_department === department)
		&& [applicant.full_name, applicant.email, applicant.phone, applicant.university_id, applicant.preferred_department, applicant.second_choice_department, applicant.faculty]
			.some(value => (value || "").toLowerCase().includes(query.toLowerCase())),
	), [items, query, decision, department]);

	async function updateDepartmentDecision(
		id: string,
		field: "preferred_department_status" | "second_choice_department_status",
		next: DepartmentDecision,
	) {
		const { error: updateError } = await supabaseBrowser().from("applicants").update({ [field]: next }).eq("id", id);
		if (updateError) {
			setError(updateError.message);
			return;
		}
		setItems(previous => previous.map(applicant => applicant.id === id ? { ...applicant, [field]: next } : applicant));
	}

	function exportCsv() {
		const columns = ["full_name", "email", "phone", "university_id", "faculty", "level", "preferred_department", "preferred_department_status", "second_choice_department", "second_choice_department_status", "status"] as const;
		const csv = [
			columns.join(","),
			...filtered.map(applicant => columns.map(column =>
				`"${String(applicant[column] ?? "").replaceAll('"', '""')}"`,
			).join(",")),
		].join("\n");
		const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
		const link = document.createElement("a");
		link.href = url;
		link.download = "ohana-applicants.csv";
		link.click();
		URL.revokeObjectURL(url);
	}

	return <AppShell>
		<div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-7">
			<div>
				<p className="mb-2 text-xs font-bold tracking-[.2em] text-[#8f172b]">CANDIDATE DATABASE</p>
				<h1 className="text-2xl font-semibold sm:text-3xl">Applicants</h1>
				<p className="mt-2 text-sm text-neutral-500">{filtered.length} of {items.length} applicants shown</p>
			</div>
			<div className="flex flex-wrap gap-2">
				{isSuperAdmin && <button type="button" onClick={() => { setMessage(""); setShowAddForm(true); }} className="rounded-xl bg-[#8f172b] px-4 py-3 text-sm font-semibold text-white hover:bg-[#741224]">
					<UserPlus size={16} className="mr-2 inline" />Add applicant
				</button>}
				<button type="button" onClick={exportCsv} className="rounded-xl border border-neutral-200 bg-white px-4 py-3 text-sm font-semibold">
					<Download size={16} className="mr-2 inline" />Export CSV
				</button>
			</div>
		</div>

		{message && <div role="status" className="mb-4 rounded-xl bg-green-50 p-4 text-sm text-green-800">{message}</div>}
		<div className="mb-5 flex flex-wrap gap-3 rounded-2xl border border-[#ece8e5] bg-white p-3 sm:p-4">
			<div className="relative min-w-[min(100%,220px)] flex-1">
				<Search size={17} className="absolute left-3 top-3 text-neutral-400" />
				<input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name, email, ID, department…" className="w-full rounded-xl border border-neutral-200 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-[#8f172b]" />
			</div>
			<select aria-label="Filter by department" value={department} onChange={event => setDepartment(event.target.value)} className="min-w-0 max-w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm">
				<option value="all">All departments</option>{departments.map(value => <option key={value} value={value}>{value}</option>)}
			</select>
			<select aria-label="Filter by department decision" value={decision} onChange={event => setDecision(event.target.value as DepartmentDecision | "all")} className="min-w-0 max-w-full rounded-xl border border-neutral-200 bg-white px-3 py-2.5 text-sm">
				<option value="all">All decisions</option>{decisions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
			</select>
			<button type="button" aria-label="Refresh applicants" onClick={() => void load()} className="rounded-xl border border-neutral-200 px-3 py-2.5 text-sm"><RefreshCw size={16} /></button>
		</div>
		{error && <div role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">{error}</div>}

		<div className="overflow-hidden rounded-2xl border border-[#ece8e5] bg-white">
			<div className="overflow-x-auto">
				<table className="w-full min-w-[900px] text-sm">
					<thead className="bg-[#faf9f8] text-xs text-neutral-500"><tr className="text-left">
						<th className="p-4 font-medium">Applicant</th><th className="p-4 font-medium">University ID</th><th className="p-4 font-medium">Faculty / Level</th><th className="p-4 font-medium">Department choices</th><th className="p-4 font-medium">Department decisions</th>
					</tr></thead>
					<tbody>
						{loading ? <tr><td colSpan={5} className="p-10 text-center text-neutral-400">Loading applicants…</td></tr> : filtered.map(applicant => <tr key={applicant.id} className="border-t border-neutral-100 hover:bg-neutral-50/70">
							<td className="p-4">
								<Link href={`/applicants/${applicant.id}`} className="font-semibold text-[#8f172b] hover:underline">{applicant.full_name}</Link>
								<div className="mt-1 text-xs text-neutral-400">{applicant.email || "No email"} · {applicant.phone || "No phone"}</div>
								{canManage && <Link href={`/applicants/${applicant.id}`} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[#8f172b]"><CalendarPlus size={14} />Schedule interview</Link>}
							</td>
							<td className="p-4 text-neutral-500">{applicant.university_id || "—"}</td>
							<td className="p-4"><div>{applicant.faculty || "—"}</div><div className="mt-1 text-xs text-neutral-400">Level {applicant.level || "—"}</div></td>
							<td className="p-4">
								<div>{applicant.preferred_department || "—"}</div>
								{applicant.preferred_department && <div className="mt-1 text-xs text-neutral-400">1st choice · {DEPARTMENT_DECISION_LABELS[applicant.preferred_department_status]}</div>}
								{applicant.second_choice_department && <><div className="mt-2">{applicant.second_choice_department}</div><div className="mt-1 text-xs text-neutral-400">2nd choice · {DEPARTMENT_DECISION_LABELS[applicant.second_choice_department_status]}</div></>}
							</td>
							<td className="p-4">
								<div className="space-y-2">
									{applicant.preferred_department && <label className="block text-xs text-neutral-500">
										1st choice · {applicant.preferred_department}
										<select aria-label={`Decision for ${applicant.full_name} in ${applicant.preferred_department}`} value={applicant.preferred_department_status} onChange={event => void updateDepartmentDecision(applicant.id, "preferred_department_status", event.target.value as DepartmentDecision)} className="mt-1 block w-full min-w-[155px] rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs">
											{Object.entries(DEPARTMENT_DECISION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
										</select>
									</label>}
									{applicant.second_choice_department && <label className="block text-xs text-neutral-500">
										2nd choice · {applicant.second_choice_department}
										<select aria-label={`Decision for ${applicant.full_name} in ${applicant.second_choice_department}`} value={applicant.second_choice_department_status} onChange={event => void updateDepartmentDecision(applicant.id, "second_choice_department_status", event.target.value as DepartmentDecision)} className="mt-1 block w-full min-w-[155px] rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs">
											{Object.entries(DEPARTMENT_DECISION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
										</select>
									</label>}
									{!applicant.preferred_department && !applicant.second_choice_department && <span className="text-neutral-400">—</span>}
								</div>
							</td>
						</tr>)}
						{!loading && !error && filtered.length === 0 && <tr><td colSpan={5} className="p-10 text-center text-neutral-400">{items.length === 0 ? "No applicants are visible. Confirm the import is complete and your account has an authorized role." : "No applicants match the current search or filters."}</td></tr>}
					</tbody>
				</table>
			</div>
		</div>

		{showAddForm && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={event => { if (event.target === event.currentTarget && !saving) setShowAddForm(false); }}>
			<section role="dialog" aria-modal="true" aria-labelledby="add-applicant-title" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
				<div className="mb-5 flex items-start justify-between gap-4">
					<div><h2 id="add-applicant-title" className="text-xl font-semibold">Add applicant</h2><p className="mt-1 text-sm text-neutral-500">Enter the applicant’s details below.</p></div>
					<button type="button" aria-label="Close form" disabled={saving} onClick={() => setShowAddForm(false)} className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 disabled:opacity-50"><X size={20} /></button>
				</div>
				<form onSubmit={event => void addApplicant(event)} className="space-y-5">
					<div className="grid gap-4 sm:grid-cols-2">
						<label className="text-sm font-medium sm:col-span-2">Full name <span className="text-red-600">*</span><input required maxLength={120} value={draft.full_name} onChange={event => setDraft({ ...draft, full_name: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">Email<input type="email" maxLength={254} value={draft.email} onChange={event => setDraft({ ...draft, email: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">Phone<input type="tel" maxLength={40} value={draft.phone} onChange={event => setDraft({ ...draft, phone: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">University ID<input maxLength={80} value={draft.university_id} onChange={event => setDraft({ ...draft, university_id: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">Faculty<input maxLength={120} value={draft.faculty} onChange={event => setDraft({ ...draft, faculty: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">Level<input maxLength={40} value={draft.level} onChange={event => setDraft({ ...draft, level: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium">First-choice department<select value={draft.preferred_department} onChange={event => setDraft({ ...draft, preferred_department: event.target.value })} className={`${inputClass} mt-1.5`}><option value="">Select a department</option>{availableDepartments.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
						<label className="text-sm font-medium">Second-choice department<select value={draft.second_choice_department} onChange={event => setDraft({ ...draft, second_choice_department: event.target.value })} className={`${inputClass} mt-1.5`}><option value="">Select a department</option>{availableDepartments.map(value => <option key={value} value={value}>{value}</option>)}</select></label>
						<label className="text-sm font-medium sm:col-span-2">Previous experience<textarea maxLength={5000} rows={3} value={draft.previous_experience} onChange={event => setDraft({ ...draft, previous_experience: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
						<label className="text-sm font-medium sm:col-span-2">Why do you want to join?<textarea maxLength={5000} rows={3} value={draft.why_join} onChange={event => setDraft({ ...draft, why_join: event.target.value })} className={`${inputClass} mt-1.5`} /></label>
					</div>
					<div className="flex justify-end gap-3 border-t border-neutral-100 pt-4">
						<button type="button" disabled={saving} onClick={() => setShowAddForm(false)} className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold disabled:opacity-50">Cancel</button>
						<button type="submit" disabled={saving} className="rounded-xl bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#741224] disabled:opacity-50">{saving ? "Adding…" : "Add applicant"}</button>
					</div>
				</form>
			</section>
		</div>}
	</AppShell>;
}
