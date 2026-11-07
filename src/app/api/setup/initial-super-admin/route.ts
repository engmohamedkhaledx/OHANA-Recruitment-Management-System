import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createServiceRoleClient, hasSameOrigin, inviteAccount } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

function matchesSetupToken(provided: string, expected: string): boolean {
	const providedBuffer = Buffer.from(provided);
	const expectedBuffer = Buffer.from(expected);
	return providedBuffer.length === expectedBuffer.length && timingSafeEqual(providedBuffer, expectedBuffer);
}

async function getActiveSuperAdminCount() {
	const admin = createServiceRoleClient();
	const { count, error } = await admin.schema("public").from("profiles")
		.select("id", { count: "exact", head: true })
		.eq("role", "super_admin")
		.eq("is_active", true);
	if (error) throw new Error("Could not check whether initial setup is complete.");
	return count ?? 0;
}

export async function GET() {
	if (!process.env.OHANA_SUPER_ADMIN_SETUP_TOKEN || process.env.OHANA_SUPER_ADMIN_SETUP_TOKEN.length < 32) {
		return NextResponse.json({ available: false });
	}
	try {
		return NextResponse.json({ available: (await getActiveSuperAdminCount()) === 0 }, { headers: { "Cache-Control": "no-store" } });
	} catch {
		return NextResponse.json({ error: "Could not check setup status." }, { status: 500 });
	}
}

export async function POST(request: Request) {
	if (!hasSameOrigin(request)) {
		return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
	}

	const expectedToken = process.env.OHANA_SUPER_ADMIN_SETUP_TOKEN;
	if (!expectedToken || expectedToken.length < 32) {
		return NextResponse.json({ error: "Initial setup is disabled. Configure a 32-character setup token on the server." }, { status: 404 });
	}

	const body = await request.json().catch(() => null);
	const token = typeof body?.token === "string" ? body.token : "";
	if (!matchesSetupToken(token, expectedToken)) {
		return NextResponse.json({ error: "The setup token is incorrect." }, { status: 401 });
	}

	const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
	const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
		return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
	}
	if (!fullName || fullName.length > 120) {
		return NextResponse.json({ error: "Enter a name between 1 and 120 characters." }, { status: 400 });
	}

	try {
		if (await getActiveSuperAdminCount() > 0) {
			return NextResponse.json({ error: "Initial setup is already complete. Sign in as a super admin to invite users." }, { status: 409 });
		}
		const result = await inviteAccount(createServiceRoleClient(), {
			email,
			fullName,
			role: "super_admin",
			departmentId: null,
		});
		if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
		return NextResponse.json({
			message: result.invited
				? "Super admin invitation sent. Complete setup from the invitation email."
				: "Existing account promoted to super admin. Sign out and sign back in.",
		}, { status: result.invited ? 201 : 200 });
	} catch {
		return NextResponse.json({ error: "Initial setup failed. Check the server configuration and database migrations." }, { status: 500 });
	}
}