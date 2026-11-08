"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import AppShell from "@/components/AppShell";
import type { AppRole } from "@/lib/types";

type TeamMember = { id: string; email: string | null; full_name: string; role: AppRole; is_active: boolean; department_id: string | null; department_name: string | null };
type Department = { id: string; name: string };
type MemberDraft = { role: AppRole; departmentId: string };

const roles: { value: AppRole; label: string }[] = [
	{ value: "super_admin", label: "Super admin" },
	{ value: "president", label: "President" },
	{ value: "vice_president", label: "Vice president" },
	{ value: "hr", label: "HR" },
	{ value: "department_head", label: "Department head" },
	{ value: "interviewer", label: "Interviewer" },
];

export default function Page() {
	const [members, setMembers] = useState<TeamMember[]>([]);
	const [departments, setDepartments] = useState<Department[]>([]);
	const [fullName, setFullName] = useState("");
	const [email, setEmail] = useState("");
	const [initialPassword, setInitialPassword] = useState("");
	const [role, setRole] = useState<AppRole>("hr");
	const [departmentId, setDepartmentId] = useState("");
	const [loading, setLoading] = useState(true);
	const [canManage, setCanManage] = useState(false);
	const [busy, setBusy] = useState(false);
	const [updatingId, setUpdatingId] = useState("");
	const [drafts, setDrafts] = useState<Record<string, MemberDraft>>({});
	const [error, setError] = useState("");
	const [success, setSuccess] = useState("");

	async function loadTeam() {
		setLoading(true);
		setError("");
		try {
			const response = await fetch("/api/admin/team", { cache: "no-store" });
			const data = await response.json();
			if (!response.ok) throw new Error(data.error ?? "Could not load team accounts.");
			setMembers(data.members);
			setDepartments(data.departments);
			setCanManage(data.canManage === true);
			setDrafts(Object.fromEntries(data.members.map((member: TeamMember) => [member.id, {
				role: member.role,
				departmentId: member.department_id ?? "",
			}])));
		} catch (requestError) {
			setError(requestError instanceof Error ? requestError.message : "Could not load team accounts.");
		} finally {
			setLoading(false);
		}
	}

	async function updateMember(userId: string, changes: { role?: AppRole; departmentId?: string | null; isActive?: boolean }) {
		setUpdatingId(userId);
		setError("");
		setSuccess("");
		try {
			const response = await fetch("/api/admin/team", {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ userId, ...changes }),
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error ?? "Could not update team account.");
			setSuccess(data.message ?? "Team account updated.");
			await loadTeam();
		} catch (requestError) {
			setError(requestError instanceof Error ? requestError.message : "Could not update team account.");
		} finally {
			setUpdatingId("");
		}
	}

	function saveMember(member: TeamMember) {
		const draft = drafts[member.id] ?? { role: member.role, departmentId: member.department_id ?? "" };
		void updateMember(member.id, {
			role: draft.role,
			departmentId: draft.role === "department_head" ? draft.departmentId || null : null,
		});
	}

	function toggleMember(member: TeamMember) {
		const action = member.is_active ? "deactivate" : "reactivate";
		if (!window.confirm(`Are you sure you want to ${action} ${member.full_name}?`)) return;
		void updateMember(member.id, { isActive: !member.is_active });
	}

	useEffect(() => { void loadTeam(); }, []);

	async function invite(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setError("");
		setSuccess("");
		try {
			const response = await fetch("/api/admin/team", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ fullName, email, role, departmentId: role === "department_head" ? departmentId : null, password: initialPassword || undefined }),
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error ?? "Could not create the team account.");
			setSuccess(data.message ?? `Access assigned to ${email}.`);
			setFullName("");
			setEmail("");
			setInitialPassword("");
			setDepartmentId("");
			await loadTeam();
		} catch (requestError) {
			setError(requestError instanceof Error ? requestError.message : "Could not create the team account.");
		} finally {
			setBusy(false);
		}
	}

	return <AppShell>
		<div className="mb-6 flex flex-wrap items-end justify-between gap-4 sm:mb-7">
			<div><p className="mb-2 text-xs font-bold tracking-[.2em] text-[#8f172b]">WORKSPACE</p><h1 className="text-2xl font-semibold sm:text-3xl">Team & access</h1><p className="mt-2 text-sm text-neutral-500">Invite members and assign access roles.</p></div>
			<Link href="/applicants" className="rounded-lg border border-neutral-200 bg-white px-4 py-2.5 text-sm font-semibold">Applicants</Link>
		</div>

		{error && <div role="alert" className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</div>}
		{success && <div role="status" className="mb-5 rounded-lg bg-green-50 p-4 text-sm text-green-800">{success}</div>}

		{canManage && <section className="mb-6 rounded-2xl border border-[#ece8e5] bg-white p-4 shadow-sm sm:p-6">
			<h2 className="mb-5 font-semibold">Create a team account</h2>
			<form onSubmit={invite} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
				<label className="text-sm font-medium">Full name<input required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" /></label>
				<label className="text-sm font-medium">Email<input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" /></label>
				<label className="text-sm font-medium">Role<select value={role} onChange={(event) => setRole(event.target.value as AppRole)} className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5">{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
				{role === "department_head" && <label className="text-sm font-medium">Department<select required value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5"><option value="">Choose department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select></label>}
				<label className="text-sm font-medium">Initial password (optional)<input type="password" autoComplete="new-password" minLength={8} maxLength={72} value={initialPassword} onChange={(event) => setInitialPassword(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" /><span className="mt-1 block text-xs font-normal text-neutral-500">Leave blank to email an invitation. Set one to create a ready-to-use account.</span></label>
				<div className="flex items-end sm:col-span-2 xl:col-span-3"><button disabled={busy} className="w-full rounded-lg bg-[#8f172b] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">{busy ? "Creating account…" : initialPassword ? "Create account" : "Send invitation"}</button></div>
			</form>
			<p className="mt-3 text-xs text-neutral-500">Share any initial password securely with the new member. Only an active super admin can manage team access.</p>
		</section>}

		<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 shadow-sm sm:p-6">
			<div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold">Team accounts</h2>{!canManage && <p className="mt-1 text-xs text-neutral-500">View only</p>}</div><button onClick={() => void loadTeam()} disabled={loading} className="text-sm font-medium text-[#8f172b] disabled:opacity-50">Refresh</button></div>
			{loading ? <p className="py-8 text-center text-sm text-neutral-500">Loading team accounts…</p> : members.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">No team accounts found.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[1020px] text-left text-sm"><thead className="border-b border-neutral-200 text-xs text-neutral-500"><tr><th className="py-3 pr-4 font-medium">Name</th><th className="py-3 pr-4 font-medium">Email</th><th className="py-3 pr-4 font-medium">Role</th><th className="py-3 pr-4 font-medium">Department</th><th className="py-3 pr-4 font-medium">Status</th><th className="py-3 font-medium">Actions</th></tr></thead><tbody>{members.map((member) => {
				const draft = drafts[member.id] ?? { role: member.role, departmentId: member.department_id ?? "" };
				const isUpdating = updatingId === member.id;
				return <tr key={member.id} className="border-b border-neutral-100 last:border-0">
					<td className="py-3 pr-4 font-medium">{member.full_name}</td>
					<td className="py-3 pr-4 text-neutral-500">{member.email ?? "—"}</td>
					<td className="py-3 pr-4">{canManage ? <select aria-label={`Role for ${member.full_name}`} value={draft.role} onChange={(event) => setDrafts((current) => ({ ...current, [member.id]: { ...draft, role: event.target.value as AppRole } }))} className="rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs">{roles.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select> : roles.find((item) => item.value === member.role)?.label ?? member.role}</td>
					<td className="py-3 pr-4">{canManage && draft.role === "department_head" ? <select aria-label={`Department for ${member.full_name}`} value={draft.departmentId} onChange={(event) => setDrafts((current) => ({ ...current, [member.id]: { ...draft, departmentId: event.target.value } }))} className="rounded-lg border border-neutral-200 bg-white px-2 py-2 text-xs"><option value="">Choose department</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select> : member.department_name ?? "—"}</td>
					<td className="py-3 pr-4">{member.is_active ? "Active" : "Inactive"}</td>
					<td className="py-3">{canManage && <div className="flex items-center gap-2"><button onClick={() => saveMember(member)} disabled={isUpdating || (draft.role === "department_head" && !draft.departmentId)} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium disabled:opacity-50">Save</button><button onClick={() => toggleMember(member)} disabled={isUpdating} className="rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium text-neutral-600 disabled:opacity-50">{member.is_active ? "Deactivate" : "Reactivate"}</button></div>}</td>
				</tr>;
			})}</tbody></table></div>}
		</section>
	</AppShell>;
}
