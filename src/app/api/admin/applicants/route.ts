import { NextResponse } from "next/server";
import { hasSameOrigin, requireTeamAccess } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

const applicantFields = {
	full_name: 120,
	email: 254,
	phone: 40,
	university_id: 80,
	faculty: 120,
	level: 40,
	preferred_department: 100,
	second_choice_department: 100,
	previous_experience: 5000,
	why_join: 5000,
} as const;

export async function POST(request: Request) {
	if (!hasSameOrigin(request)) {
		return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
	}

	const access = await requireTeamAccess(["super_admin"]);
	if (access.response) return access.response;

	const body: unknown = await request.json().catch(() => null);
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return NextResponse.json({ error: "Enter valid applicant details." }, { status: 400 });
	}

	const submitted = body as Record<string, unknown>;
	const applicant: Record<string, string> = {};
	for (const [field, maximumLength] of Object.entries(applicantFields)) {
		const value = submitted[field] ?? "";
		if (typeof value !== "string") {
			return NextResponse.json({ error: "Applicant fields must be text." }, { status: 400 });
		}
		const normalized = value.trim();
		if (normalized.length > maximumLength) {
			return NextResponse.json({ error: `${field.replaceAll("_", " ")} must be ${maximumLength} characters or fewer.` }, { status: 400 });
		}
		applicant[field] = normalized;
	}

	if (!applicant.full_name) {
		return NextResponse.json({ error: "Enter the applicant's full name." }, { status: 400 });
	}
	if (applicant.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(applicant.email)) {
		return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
	}

	const { data, error } = await access.admin.schema("public").from("applicants")
		.insert(applicant)
		.select("id")
		.single();
	if (error || !data) {
		return NextResponse.json({ error: "Could not add the applicant. Please try again." }, { status: 500 });
	}

	return NextResponse.json({ id: data.id }, { status: 201 });
}
