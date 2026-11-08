import { NextResponse } from "next/server";
import { hasSameOrigin, inviteAccount, isAppRole, requireTeamAccess } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

export async function GET() {
	const access = await requireTeamAccess(["super_admin", "president"]);
	if (access.response) return access.response;

	const [profilesResult, departmentsResult, usersResult] = await Promise.all([
		access.admin.schema("public").from("profiles")
			.select("id,full_name,role,department_id,is_active,created_at")
			.order("created_at", { ascending: true }),
		access.admin.schema("public").from("departments")
			.select("id,name")
			.eq("is_active", true)
			.order("name"),
		access.admin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
	]);

	if (profilesResult.error || departmentsResult.error || usersResult.error) {
		return NextResponse.json({ error: "Could not load team accounts. Check the team-access migration." }, { status: 500 });
	}

	const emailById = new Map(usersResult.data.users.map((user) => [user.id, user.email ?? null]));
	const departmentById = new Map(departmentsResult.data.map((department) => [department.id, department.name]));
	const members = profilesResult.data.map((profile) => ({
		...profile,
		email: emailById.get(profile.id) ?? null,
		department_name: profile.department_id ? departmentById.get(profile.department_id) ?? null : null,
	}));

	return NextResponse.json({ members, departments: departmentsResult.data, canManage: access.role === "super_admin" }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
	if (!hasSameOrigin(request)) {
		return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
	}

	const access = await requireTeamAccess();
	if (access.response) return access.response;

	const body = await request.json().catch(() => null);
	const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
	const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
	const role = isAppRole(body?.role) ? body.role : null;
	const departmentId = typeof body?.departmentId === "string" ? body.departmentId : null;
	const password = typeof body?.password === "string" && body.password.length > 0 ? body.password : undefined;

	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
		return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
	}
	if (body?.password !== undefined && typeof body.password !== "string") {
		return NextResponse.json({ error: "The initial password must be text." }, { status: 400 });
	}
	if (password && (password.length < 8 || Buffer.byteLength(password, "utf8") > 72)) {
		return NextResponse.json({ error: "Initial passwords must be at least 8 characters and no more than 72 bytes." }, { status: 400 });
	}
	if (!fullName || fullName.length > 120) {
		return NextResponse.json({ error: "Enter a name between 1 and 120 characters." }, { status: 400 });
	}
	if (!role) {
		return NextResponse.json({ error: "Choose a valid team role." }, { status: 400 });
	}
	if (role === "department_head" && !departmentId) {
		return NextResponse.json({ error: "Choose a department for a department head." }, { status: 400 });
	}

	let assignedDepartmentId: string | null = null;
	if (role === "department_head") {
		const { data: department, error } = await access.admin.schema("public").from("departments")
			.select("id")
			.eq("id", departmentId)
			.eq("is_active", true)
			.maybeSingle();
		if (error) return NextResponse.json({ error: "Could not verify the selected department." }, { status: 500 });
		if (!department) return NextResponse.json({ error: "The selected department is not active." }, { status: 400 });
		assignedDepartmentId = department.id;
	}

	const result = await inviteAccount(access.admin, { email, fullName, role, departmentId: assignedDepartmentId, password });
	if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });
	return NextResponse.json({
		message: result.createdWithPassword
			? "Account created with the initial password. Share the password with the user through a secure channel."
			: result.invited ? "Invitation sent." : "Existing account role updated.",
		userId: result.userId,
		invited: result.invited,
		createdWithPassword: result.createdWithPassword,
	}, { status: result.invited || result.createdWithPassword ? 201 : 200 });
}

export async function PATCH(request: Request) {
	if (!hasSameOrigin(request)) {
		return NextResponse.json({ error: "Cross-origin requests are not allowed." }, { status: 403 });
	}

	const access = await requireTeamAccess();
	if (access.response) return access.response;

	const body = await request.json().catch(() => null);
	const userId = typeof body?.userId === "string" ? body.userId : "";
	if (!userId) return NextResponse.json({ error: "A team account is required." }, { status: 400 });
	if (body.role !== undefined && !isAppRole(body.role)) {
		return NextResponse.json({ error: "Choose a valid team role." }, { status: 400 });
	}
	if (body.isActive !== undefined && typeof body.isActive !== "boolean") {
		return NextResponse.json({ error: "Account status must be active or inactive." }, { status: 400 });
	}
	if (body.departmentId !== undefined && body.departmentId !== null && typeof body.departmentId !== "string") {
		return NextResponse.json({ error: "Choose a valid department." }, { status: 400 });
	}
	if (body.role === undefined && body.isActive === undefined && body.departmentId === undefined) {
		return NextResponse.json({ error: "No account changes were provided." }, { status: 400 });
	}

	const { data: current, error: currentError } = await access.admin.schema("public").from("profiles")
		.select("id,role,department_id,is_active")
		.eq("id", userId)
		.maybeSingle();
	if (currentError) return NextResponse.json({ error: "Could not load the account to update." }, { status: 500 });
	if (!current) return NextResponse.json({ error: "Team account not found." }, { status: 404 });

	const nextRole = body.role === undefined ? current.role : body.role;
	const nextIsActive = body.isActive === undefined ? current.is_active : body.isActive;
	if (userId === access.userId && (nextRole !== "super_admin" || !nextIsActive)) {
		return NextResponse.json({ error: "You cannot demote or deactivate your own super admin account." }, { status: 409 });
	}
	let nextDepartmentId: string | null = current.department_id;
	if (nextRole !== "department_head") {
		nextDepartmentId = null;
	} else if (body.departmentId !== undefined) {
		nextDepartmentId = body.departmentId;
	}
	if (nextRole === "department_head") {
		if (!nextDepartmentId) {
			return NextResponse.json({ error: "Choose a department for a department head." }, { status: 400 });
		}
		const { data: department, error } = await access.admin.schema("public").from("departments")
			.select("id")
			.eq("id", nextDepartmentId)
			.eq("is_active", true)
			.maybeSingle();
		if (error) return NextResponse.json({ error: "Could not verify the selected department." }, { status: 500 });
		if (!department) return NextResponse.json({ error: "The selected department is not active." }, { status: 400 });
	}

	const losingSuperAdmin = current.role === "super_admin" && current.is_active && (nextRole !== "super_admin" || !nextIsActive);
	if (losingSuperAdmin) {
		const { count, error } = await access.admin.schema("public").from("profiles")
			.select("id", { count: "exact", head: true })
			.eq("role", "super_admin")
			.eq("is_active", true);
		if (error) return NextResponse.json({ error: "Could not verify the active super admin count." }, { status: 500 });
		if ((count ?? 0) <= 1) {
			return NextResponse.json({ error: "At least one active super admin must remain." }, { status: 409 });
		}
	}

	const authStatusChanged = nextIsActive !== current.is_active;
	if (authStatusChanged) {
		const { error: authError } = await access.admin.auth.admin.updateUserById(userId, {
			ban_duration: nextIsActive ? "none" : "876600h",
		});
		if (authError) return NextResponse.json({ error: "Could not update the account's Supabase Auth status." }, { status: 500 });
	}

	const { data: updated, error: updateError } = await access.admin.schema("public").from("profiles")
		.update({ role: nextRole, department_id: nextDepartmentId, is_active: nextIsActive })
		.eq("id", userId)
		.select("id")
		.maybeSingle();
	if (updateError || !updated) {
		if (authStatusChanged) {
			await access.admin.auth.admin.updateUserById(userId, { ban_duration: current.is_active ? "none" : "876600h" });
		}
		return NextResponse.json({ error: "Could not update the team account." }, { status: 500 });
	}

	const { error: auditError } = await access.admin.schema("public").from("audit_logs").insert({
		actor_id: access.userId,
		action: "UPDATE",
		entity_type: "profile",
		entity_id: userId,
		metadata: {
			old_role: current.role,
			new_role: nextRole,
			old_is_active: current.is_active,
			new_is_active: nextIsActive,
			old_department_id: current.department_id,
			new_department_id: nextDepartmentId,
		},
	});
	if (auditError) {
		return NextResponse.json({ error: "Account updated, but its audit record could not be written." }, { status: 500 });
	}

	return NextResponse.json({ message: "Team account updated." });
}