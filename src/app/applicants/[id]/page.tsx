"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import AppShell from "@/components/AppShell";
import { supabaseBrowser } from "@/lib/supabase";
import { DEPARTMENT_DECISION_LABELS, STATUS_LABELS, type ApplicantStatus, type AppRole, type DepartmentDecision } from "@/lib/types";
import { ArrowLeft, Download, FileUp, Trash2 } from "lucide-react";

const bucket = "ohana-applicant-files";
const managementRoles: AppRole[] = ["super_admin", "president", "vice_president", "hr"];
const interviewStatuses = ["scheduled", "in_progress", "completed", "cancelled", "no_show"] as const;
const scoreFields = [
	["communication", "Communication"],
	["teamwork", "Teamwork"],
	["problem_solving", "Problem solving"],
	["commitment", "Commitment"],
	["creativity", "Creativity"],
	["department_knowledge", "Department knowledge"],
] as const;

type InterviewDraft = { title: string; scheduledAt: string; duration: string; location: string; meetingUrl: string; notes: string };
type EvaluationDraft = { scores: Record<string, string>; strengths: string; weaknesses: string; notes: string; recommendation: string };

export default function ApplicantDetailPage() {
	const params = useParams<{ id: string }>();
	const applicantId = params.id;
	const [applicant, setApplicant] = useState<any>(null);
	const [notes, setNotes] = useState("");
	const [status, setStatus] = useState<ApplicantStatus>("new");
	const [preferredDepartmentStatus, setPreferredDepartmentStatus] = useState<DepartmentDecision>("pending");
	const [secondChoiceDepartmentStatus, setSecondChoiceDepartmentStatus] = useState<DepartmentDecision>("pending");
	const [interviews, setInterviews] = useState<any[]>([]);
	const [attachments, setAttachments] = useState<any[]>([]);
	const [attachmentsError, setAttachmentsError] = useState("");
	const [members, setMembers] = useState<any[]>([]);
	const [selectedPanelists, setSelectedPanelists] = useState<string[]>([]);
	const [role, setRole] = useState<AppRole | null>(null);
	const [userId, setUserId] = useState("");
	const [loading, setLoading] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [message, setMessage] = useState("");
	const [interviewDraft, setInterviewDraft] = useState<InterviewDraft>({ title: "Recruitment Interview", scheduledAt: "", duration: "20", location: "", meetingUrl: "", notes: "" });
	const [evaluationDrafts, setEvaluationDrafts] = useState<Record<string, EvaluationDraft>>({});
	const isManager = role !== null && managementRoles.includes(role);

	const loadApplicant = useCallback(async () => {
		setLoading(true);
		setError("");
		setAttachmentsError("");
		try {
			const db = supabaseBrowser();
			const { data: { user }, error: userError } = await db.auth.getUser();
			if (userError || !user) throw new Error("Sign in to view this applicant.");
			setUserId(user.id);

			const [{ data: applicantData, error: applicantError }, { data: interviewData, error: interviewError }, { data: attachmentData, error: attachmentError }, { data: profile, error: profileError }] = await Promise.all([
				db.from("applicants").select("*").eq("id", applicantId).maybeSingle(),
				db.from("interviews").select("id,title,scheduled_at,duration_minutes,location,meeting_url,status,notes,interview_panelists(id,interviewer_id,profiles(id,full_name,role)),evaluations(id,interviewer_id,communication,teamwork,problem_solving,commitment,creativity,department_knowledge,strengths,weaknesses,notes,recommendation,submitted_at)").eq("applicant_id", applicantId).order("scheduled_at", { ascending: true }),
				db.from("applicant_attachments").select("id,storage_path,file_name,content_type,size_bytes,created_at,uploaded_by").eq("applicant_id", applicantId).order("created_at", { ascending: false }),
				db.from("profiles").select("role").eq("id", user.id).maybeSingle(),
			]);
			if (applicantError) throw new Error(applicantError.message);
			if (!applicantData) throw new Error("Applicant not found or your account does not have access.");
			if (interviewError) throw new Error(interviewError.message);
			if (profileError) throw new Error(profileError.message);
			setApplicant(applicantData);
			setNotes(applicantData.internal_notes ?? "");
			setStatus(applicantData.status);
			setPreferredDepartmentStatus(applicantData.preferred_department_status ?? "pending");
			setSecondChoiceDepartmentStatus(applicantData.second_choice_department_status ?? "pending");
			setInterviews(interviewData ?? []);
			setAttachments(attachmentData ?? []);
			if (attachmentError) {
				setAttachmentsError(attachmentError.message.includes("applicant_attachments")
					? "Attachments are not configured yet. Apply supabase/migrations/0005_applicant_attachments.sql in Supabase."
					: attachmentError.message);
			}
			setRole(profile?.role ?? null);

			if (managementRoles.includes(profile?.role)) {
				const { data: team, error: teamError } = await db.from("profiles").select("id,full_name,role").eq("is_active", true).order("full_name");
				if (teamError) throw new Error(teamError.message);
				setMembers(team ?? []);
			}
		} catch (loadError) {
			setError(loadError instanceof Error ? loadError.message : "Unable to load applicant details.");
		} finally {
			setLoading(false);
		}
	}, [applicantId]);

	useEffect(() => { if (applicantId) void loadApplicant(); }, [applicantId, loadApplicant]);

	async function saveApplicant(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setError("");
		setMessage("");
		const { error: saveError } = await supabaseBrowser().from("applicants").update({
			internal_notes: notes,
			status,
			preferred_department_status: preferredDepartmentStatus,
			second_choice_department_status: secondChoiceDepartmentStatus,
		}).eq("id", applicantId);
		if (saveError) setError(saveError.message);
		else setMessage("Applicant updates saved.");
		setBusy(false);
	}

	async function uploadAttachment(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const file = (form.elements.namedItem("attachment") as HTMLInputElement).files?.[0];
		if (!file || !userId) return;
		if (file.size > 10 * 1024 * 1024) { setError("Files must be 10 MB or smaller."); return; }
		if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.type)) { setError("Upload a PDF, JPG, PNG, or WebP file."); return; }
		setBusy(true);
		setError("");
		setMessage("");
		const safeName = file.name.normalize("NFKC").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "attachment";
		const storagePath = `${applicantId}/${crypto.randomUUID()}-${safeName}`;
		const db = supabaseBrowser();
		const { error: storageError } = await db.storage.from(bucket).upload(storagePath, file, { contentType: file.type, upsert: false });
		if (storageError) {
			setError(storageError.message);
		} else {
			const { error: recordError } = await db.from("applicant_attachments").insert({ applicant_id: applicantId, uploaded_by: userId, storage_path: storagePath, file_name: file.name, content_type: file.type, size_bytes: file.size });
			if (recordError) {
				await db.storage.from(bucket).remove([storagePath]);
				setError(recordError.message);
			} else {
				form.reset();
				setMessage("Attachment uploaded.");
				await loadApplicant();
			}
		}
		setBusy(false);
	}

	async function openAttachment(storagePath: string) {
		const openedWindow = window.open("about:blank", "_blank");
		const { data, error: signedUrlError } = await supabaseBrowser().storage.from(bucket).createSignedUrl(storagePath, 60);
		if (signedUrlError) {
			openedWindow?.close();
			setError(signedUrlError.message);
		} else if (data?.signedUrl && openedWindow) {
			openedWindow.opener = null;
			openedWindow.location.href = data.signedUrl;
		} else {
			openedWindow?.close();
			setError("Allow pop-ups to open this private attachment.");
		}
	}

	async function removeAttachment(attachment: any) {
		if (!window.confirm(`Remove ${attachment.file_name}?`)) return;
		const db = supabaseBrowser();
		const { error: storageError } = await db.storage.from(bucket).remove([attachment.storage_path]);
		if (storageError) { setError(storageError.message); return; }
		const { error: recordError } = await db.from("applicant_attachments").delete().eq("id", attachment.id);
		if (recordError) setError(recordError.message);
		else setAttachments((current) => current.filter((item) => item.id !== attachment.id));
	}

	async function scheduleInterview(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setError("");
		setMessage("");
		const db = supabaseBrowser();
		const { data: interview, error: interviewError } = await db.from("interviews").insert({
			applicant_id: applicantId,
			title: interviewDraft.title.trim(),
			scheduled_at: new Date(interviewDraft.scheduledAt).toISOString(),
			duration_minutes: Number(interviewDraft.duration),
			location: interviewDraft.location.trim() || null,
			meeting_url: interviewDraft.meetingUrl.trim() || null,
			notes: interviewDraft.notes.trim() || null,
			created_by: userId,
		}).select("id").single();
		if (interviewError) {
			setError(interviewError.message);
		} else {
			const { error: panelError } = selectedPanelists.length
				? await db.from("interview_panelists").insert(selectedPanelists.map((interviewerId) => ({ interview_id: interview.id, interviewer_id: interviewerId })))
				: { error: null };
			if (panelError) setError(`Interview created, but panel assignment failed: ${panelError.message}`);
			else {
				setMessage("Interview scheduled and panel assigned.");
				setInterviewDraft({ title: "Recruitment Interview", scheduledAt: "", duration: "20", location: "", meetingUrl: "", notes: "" });
				setSelectedPanelists([]);
				await loadApplicant();
			}
		}
		setBusy(false);
	}

	async function updateInterviewStatus(interviewId: string, nextStatus: string) {
		const { error: updateError } = await supabaseBrowser().from("interviews").update({ status: nextStatus }).eq("id", interviewId);
		if (updateError) setError(updateError.message);
		else await loadApplicant();
	}

	async function saveEvaluation(event: FormEvent<HTMLFormElement>, interviewId: string) {
		event.preventDefault();
		const draft = evaluationDrafts[interviewId];
		if (!draft || !userId) return;
		const scores = Object.fromEntries(scoreFields.map(([key]) => [key, Number(draft.scores[key])])) as Record<string, number>;
		if (Object.values(scores).some((score) => !Number.isInteger(score) || score < 1 || score > 10)) {
			setError("Enter a score from 1 to 10 for each criterion.");
			return;
		}
		setBusy(true);
		setError("");
		setMessage("");
		const db = supabaseBrowser();
		const current = interviews.find((interview) => interview.id === interviewId)?.evaluations?.find((item: any) => item.interviewer_id === userId);
		const values = { ...scores, strengths: draft.strengths || null, weaknesses: draft.weaknesses || null, notes: draft.notes || null, recommendation: draft.recommendation };
		const result = current
			? await db.from("evaluations").update(values).eq("id", current.id)
			: await db.from("evaluations").insert({ interview_id: interviewId, interviewer_id: userId, ...values });
		if (result.error) setError(result.error.message);
		else { setMessage("Evaluation saved."); await loadApplicant(); }
		setBusy(false);
	}

	function togglePanelist(interviewerId: string) {
		setSelectedPanelists((current) => current.includes(interviewerId) ? current.filter((id) => id !== interviewerId) : [...current, interviewerId]);
	}

	return <AppShell>
		<div className="mb-5 sm:mb-6"><Link href="/applicants" className="inline-flex items-center gap-2 text-sm text-neutral-500 hover:text-neutral-900"><ArrowLeft size={16}/>Applicants</Link></div>
		{error && <div role="alert" className="mb-5 rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</div>}
		{message && <div role="status" className="mb-5 rounded-lg bg-green-50 p-4 text-sm text-green-800">{message}</div>}
		{loading ? <p className="py-16 text-center text-sm text-neutral-500">Loading applicant…</p> : applicant ? <>
			<header className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:mb-8 sm:gap-5">
				<div className="min-w-0"><p className="mb-2 text-xs font-bold tracking-[.2em] text-[#8f172b]">APPLICANT PROFILE</p><h1 className="break-words text-2xl font-semibold sm:text-3xl">{applicant.full_name}</h1><p className="mt-2 break-words text-sm text-neutral-500">{applicant.email ?? "No email"} · {applicant.phone ?? "No phone"}</p></div>
				{isManager && <label className="text-sm font-medium">Status<select value={status} onChange={(event) => setStatus(event.target.value as ApplicantStatus)} className="ml-3 rounded-lg border border-neutral-200 bg-white px-3 py-2">{Object.entries(STATUS_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
			</header>

			<div className="grid min-w-0 gap-5 sm:gap-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
				<div className="min-w-0 space-y-5 sm:space-y-8">
					<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<h2 className="mb-5 font-semibold">Application details</h2>
						<dl className="grid gap-x-6 gap-y-5 sm:grid-cols-2">{[["Application ID", applicant.application_id], ["University ID", applicant.university_id], ["Faculty", applicant.faculty], ["Level", applicant.level], ["First choice", applicant.preferred_department], ["Second choice", applicant.second_choice_department], ["Previous experience", applicant.previous_experience], ["Submitted", applicant.source_created_at]].map(([label, value]) => <div key={label}><dt className="text-xs text-neutral-500">{label}</dt><dd className="mt-1 whitespace-pre-wrap text-sm">{value || "—"}</dd></div>)}</dl>
						{applicant.why_join && <div className="mt-5 border-t border-neutral-100 pt-4"><p className="text-xs text-neutral-500">Why join OHANA</p><p className="mt-1 whitespace-pre-wrap text-sm">{applicant.why_join}</p></div>}
					</section>

					<form onSubmit={isManager ? saveApplicant : undefined} className="space-y-5 sm:space-y-8">
					<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<h2 className="mb-1 font-semibold">Department decisions</h2>
						<p className="mb-4 text-sm text-neutral-500">Set a separate outcome for each department choice.</p>
						<div className="grid gap-4 sm:grid-cols-2">
							{applicant.preferred_department && <label className="text-sm font-medium">1st choice · {applicant.preferred_department}
								<select disabled={!isManager} value={preferredDepartmentStatus} onChange={(event) => setPreferredDepartmentStatus(event.target.value as DepartmentDecision)} className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-sm disabled:bg-neutral-50">
									{Object.entries(DEPARTMENT_DECISION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
								</select>
							</label>}
							{applicant.second_choice_department && <label className="text-sm font-medium">2nd choice · {applicant.second_choice_department}
								<select disabled={!isManager} value={secondChoiceDepartmentStatus} onChange={(event) => setSecondChoiceDepartmentStatus(event.target.value as DepartmentDecision)} className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2.5 text-sm disabled:bg-neutral-50">
									{Object.entries(DEPARTMENT_DECISION_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
								</select>
							</label>}
							{!applicant.preferred_department && !applicant.second_choice_department && <p className="text-sm text-neutral-500">No department choices were recorded.</p>}
						</div>
					</section>

					<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<h2 className="mb-4 font-semibold">Internal notes</h2>
						{isManager ? <><textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={5} maxLength={10000} className="w-full rounded-lg border border-neutral-200 p-3 text-sm outline-none focus:border-[#8f172b]" placeholder="Recruitment notes…"/><button disabled={busy} className="mt-3 rounded-lg bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Save applicant updates</button></> : <p className="whitespace-pre-wrap text-sm text-neutral-600">{notes || "No internal notes."}</p>}
					</section>
					</form>

					<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h2 className="font-semibold">Attachments</h2>{isManager && !attachmentsError && <form onSubmit={uploadAttachment} className="flex items-center gap-2"><label className="flex cursor-pointer items-center gap-2 rounded-lg border border-neutral-200 px-3 py-2 text-xs font-medium"><FileUp size={15}/>Add file<input required name="attachment" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only"/></label><button disabled={busy} className="rounded-lg bg-[#8f172b] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Upload</button></form>}</div>
						{attachmentsError && <p role="alert" className="mb-3 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">{attachmentsError}</p>}
						<p className="mb-3 text-xs text-neutral-500">Private files only. PDF, JPG, PNG or WebP, up to 10 MB.</p>
						{attachments.length === 0 ? <p className="text-sm text-neutral-500">No attachments.</p> : <ul className="divide-y divide-neutral-100">{attachments.map((attachment) => <li key={attachment.id} className="flex items-center justify-between gap-3 py-3"><button onClick={() => void openAttachment(attachment.storage_path)} className="flex min-w-0 items-center gap-2 text-left text-sm font-medium text-[#8f172b]"><Download size={15}/><span className="truncate">{attachment.file_name}</span></button><span className="shrink-0 text-xs text-neutral-400">{Math.ceil(attachment.size_bytes / 1024)} KB</span>{isManager && <button aria-label={`Remove ${attachment.file_name}`} onClick={() => void removeAttachment(attachment)} className="shrink-0 p-1 text-neutral-400 hover:text-red-700"><Trash2 size={15}/></button>}</li>)}</ul>}
					</section>
				</div>

				<aside className="min-w-0 space-y-5 sm:space-y-8">
					{isManager && <section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<h2 className="mb-4 font-semibold">Schedule interview</h2>
						<form onSubmit={scheduleInterview} className="space-y-3">
							<label className="block text-xs font-medium">Interview title<input required maxLength={120} value={interviewDraft.title} onChange={(event) => setInterviewDraft({ ...interviewDraft, title: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<label className="block text-xs font-medium">Date and time<input required type="datetime-local" value={interviewDraft.scheduledAt} onChange={(event) => setInterviewDraft({ ...interviewDraft, scheduledAt: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<label className="block text-xs font-medium">Duration (minutes)<input required type="number" min={5} max={240} value={interviewDraft.duration} onChange={(event) => setInterviewDraft({ ...interviewDraft, duration: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<label className="block text-xs font-medium">Location<input value={interviewDraft.location} onChange={(event) => setInterviewDraft({ ...interviewDraft, location: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<label className="block text-xs font-medium">Meeting URL<input type="url" value={interviewDraft.meetingUrl} onChange={(event) => setInterviewDraft({ ...interviewDraft, meetingUrl: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<label className="block text-xs font-medium">Panelists<select multiple value={selectedPanelists} onChange={(event) => setSelectedPanelists(Array.from(event.target.selectedOptions, (option) => option.value))} className="mt-1.5 h-28 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm">{members.filter((member) => member.role === "interviewer" || member.role === "department_head").map((member) => <option key={member.id} value={member.id}>{member.full_name} · {member.role}</option>)}</select></label>
							<label className="block text-xs font-medium">Interview notes<textarea rows={2} value={interviewDraft.notes} onChange={(event) => setInterviewDraft({ ...interviewDraft, notes: event.target.value })} className="mt-1.5 w-full rounded-lg border border-neutral-200 px-3 py-2.5 text-sm"/></label>
							<button disabled={busy} className="w-full rounded-lg bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60">Schedule interview</button>
						</form>
					</section>}

					<section className="rounded-2xl border border-[#ece8e5] bg-white p-4 sm:p-6">
						<h2 className="mb-4 font-semibold">Interview history</h2>
						{interviews.length === 0 ? <p className="text-sm text-neutral-500">No interviews scheduled.</p> : <div className="space-y-5">{interviews.map((interview) => {
							const myEvaluation = interview.evaluations?.find((item: any) => item.interviewer_id === userId);
							const draft = evaluationDrafts[interview.id] ?? {
								scores: Object.fromEntries(scoreFields.map(([key]) => [key, String(myEvaluation?.[key] ?? "")])) as Record<string, string>,
								strengths: myEvaluation?.strengths ?? "", weaknesses: myEvaluation?.weaknesses ?? "", notes: myEvaluation?.notes ?? "", recommendation: myEvaluation?.recommendation ?? "recommended",
							};
							const isPanelist = interview.interview_panelists?.some((panelist: any) => panelist.interviewer_id === userId);
							return <article key={interview.id} className="border-t border-neutral-100 pt-4 first:border-0 first:pt-0">
								<div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-sm font-semibold">{interview.title}</h3><p className="mt-1 text-xs text-neutral-500">{new Date(interview.scheduled_at).toLocaleString()} · {interview.duration_minutes} min</p><p className="mt-1 text-xs text-neutral-500">{interview.location || "Location not set"}</p></div>{isManager ? <select aria-label="Interview status" value={interview.status} onChange={(event) => void updateInterviewStatus(interview.id, event.target.value)} className="rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs">{interviewStatuses.map((item) => <option key={item} value={item}>{item.replaceAll("_", " ")}</option>)}</select> : <span className="text-xs text-neutral-500">{interview.status}</span>}</div>
								{interview.interview_panelists?.length > 0 && <p className="mt-2 text-xs text-neutral-500">Panel: {interview.interview_panelists.map((panelist: any) => panelist.profiles?.full_name ?? "Interviewer").join(", ")}</p>}
								{isPanelist && <form onSubmit={(event) => void saveEvaluation(event, interview.id)} className="mt-4 border-t border-neutral-100 pt-4"><h4 className="mb-3 text-xs font-semibold">Your evaluation</h4><div className="grid grid-cols-2 gap-3">{scoreFields.map(([key, label]) => <label key={key} className="text-xs text-neutral-600">{label}<input required type="number" min={1} max={10} value={draft.scores[key]} onChange={(event) => setEvaluationDrafts((current) => ({ ...current, [interview.id]: { ...draft, scores: { ...draft.scores, [key]: event.target.value } } }))} className="mt-1 w-full rounded-lg border border-neutral-200 px-2 py-2"/></label>)}</div><div className="mt-3 space-y-3"><label className="block text-xs text-neutral-600">Recommendation<select value={draft.recommendation} onChange={(event) => setEvaluationDrafts((current) => ({ ...current, [interview.id]: { ...draft, recommendation: event.target.value } }))} className="mt-1 w-full rounded-lg border border-neutral-200 bg-white px-2 py-2"><option value="strongly_recommended">Strongly recommended</option><option value="recommended">Recommended</option><option value="maybe">Maybe</option><option value="not_recommended">Not recommended</option></select></label><label className="block text-xs text-neutral-600">Strengths<textarea value={draft.strengths} onChange={(event) => setEvaluationDrafts((current) => ({ ...current, [interview.id]: { ...draft, strengths: event.target.value } }))} rows={2} className="mt-1 w-full rounded-lg border border-neutral-200 px-2 py-2"/></label><label className="block text-xs text-neutral-600">Areas to improve<textarea value={draft.weaknesses} onChange={(event) => setEvaluationDrafts((current) => ({ ...current, [interview.id]: { ...draft, weaknesses: event.target.value } }))} rows={2} className="mt-1 w-full rounded-lg border border-neutral-200 px-2 py-2"/></label><label className="block text-xs text-neutral-600">Notes<textarea value={draft.notes} onChange={(event) => setEvaluationDrafts((current) => ({ ...current, [interview.id]: { ...draft, notes: event.target.value } }))} rows={2} className="mt-1 w-full rounded-lg border border-neutral-200 px-2 py-2"/></label></div><button disabled={busy} className="mt-3 rounded-lg bg-[#8f172b] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">Save evaluation</button></form>}
								{isManager && interview.evaluations?.length > 0 && <div className="mt-4 space-y-2 border-t border-neutral-100 pt-3"><h4 className="text-xs font-semibold">Panel evaluations</h4>{interview.evaluations.map((evaluation: any) => <p key={evaluation.id} className="text-xs text-neutral-600">{members.find((member) => member.id === evaluation.interviewer_id)?.full_name ?? "Panelist"}: {evaluation.recommendation} · {scoreFields.reduce((total, [key]) => total + evaluation[key], 0)}/60</p>)}</div>}
							</article>;
						})}</div>}
					</section>
				</aside>
			</div>
		</> : <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error || "Applicant not found."}</p>}
	</AppShell>;
}