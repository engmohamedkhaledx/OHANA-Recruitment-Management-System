import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { AppRole } from "@/lib/types";

export const APP_ROLES: readonly AppRole[] = [
	"super_admin",
	"president",
	"vice_president",
	"hr",
	"department_head",
	"interviewer",
];

export function isAppRole(value: unknown): value is AppRole {
	return typeof value === "string" && APP_ROLES.includes(value as AppRole);
}

export function createServiceRoleClient(): SupabaseClient {
	const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
	const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
	if (!url || !serviceRoleKey) throw new Error("Supabase server configuration is incomplete.");

	return createClient(url, serviceRoleKey, {
		auth: { persistSession: false, autoRefreshToken: false },
	});
}

export async function requireTeamAccess(allowedRoles: readonly AppRole[] = ["super_admin"]): Promise<
	| { admin: SupabaseClient; userId: string; role: AppRole; response?: never }
	| { admin?: never; userId?: never; role?: never; response: NextResponse }
> {
	const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
	const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
	if (!url || !publishableKey) {
		return { response: NextResponse.json({ error: "Supabase server configuration is incomplete." }, { status: 500 }) };
	}

	const cookieStore = await cookies();
	const authClient = createServerClient(url, publishableKey, {
		cookies: {
			getAll() {
				return cookieStore.getAll();
			},
			setAll(cookiesToSet: Parameters<NonNullable<CookieMethodsServer["setAll"]>>[0]) {
				cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
			},
		},
	});

	const { data: { user }, error: authError } = await authClient.auth.getUser();
	if (authError || !user) {
		return { response: NextResponse.json({ error: "Sign in to manage team access." }, { status: 401 }) };
	}

	const { data: profile, error: profileError } = await authClient
		.schema("public")
		.from("profiles")
		.select("role,is_active")
		.eq("id", user.id)
		.maybeSingle();

	if (profileError) {
		return { response: NextResponse.json({ error: "Could not verify your account permissions." }, { status: 500 }) };
	}
	if (!profile || !profile.is_active || !allowedRoles.includes(profile.role)) {
		return { response: NextResponse.json({ error: "Your account is not permitted to access team accounts." }, { status: 403 }) };
	}

	try {
		return { admin: createServiceRoleClient(), userId: user.id, role: profile.role };
	} catch {
		return { response: NextResponse.json({ error: "Supabase server configuration is incomplete." }, { status: 500 }) };
	}
}

export function hasSameOrigin(request: Request): boolean {
	const origin = request.headers.get("origin");
	return !origin || origin === new URL(request.url).origin;
}

export async function inviteAccount(
	admin: SupabaseClient,
	account: { email: string; fullName: string; role: AppRole; departmentId: string | null; password?: string },
): Promise<{ userId: string; invited: boolean; createdWithPassword: boolean } | { error: string; status: number }> {
	const { data: usersData, error: usersError } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
	if (usersError) {
		return { error: "Could not check whether this email already has an account.", status: 500 };
	}
	const existingUser = usersData.users.find((user) => user.email?.toLowerCase() === account.email);
	if (existingUser && account.password) {
		return { error: "An account with this email already exists. Its password was not changed; leave the password field empty to update its role.", status: 409 };
	}

	let userId: string;
	let invited = false;
	let createdWithPassword = false;

	if (existingUser) {
		userId = existingUser.id;
	} else if (account.password) {
		const { data, error } = await admin.auth.admin.createUser({
			email: account.email,
			password: account.password,
			email_confirm: true,
			user_metadata: { full_name: account.fullName },
		});
		if (error || !data.user) {
			return { error: error?.message ?? "Supabase did not return the created user.", status: 400 };
		}
		userId = data.user.id;
		createdWithPassword = true;
	} else {
		const { data, error } = await admin.auth.admin.inviteUserByEmail(account.email, {
			data: { full_name: account.fullName },
		});
		if (error || !data.user) {
			return { error: error?.message ?? "Supabase did not return the invited user.", status: 400 };
		}
		userId = data.user.id;
		invited = true;
	}

	const { error: profileError } = await admin
		.schema("public")
		.from("profiles")
		.upsert({
			id: userId,
			full_name: account.fullName,
			role: account.role,
			department_id: account.departmentId,
			is_active: true,
		}, { onConflict: "id" });

	if (profileError) {
		if (createdWithPassword) {
			const { error: cleanupError } = await admin.auth.admin.deleteUser(userId);
			return {
				error: cleanupError
					? "The account was created, but its role could not be saved or automatically removed. Contact support before retrying."
					: "The account could not be created because its role could not be saved. Check the latest database migration and try again.",
				status: 500,
			};
		}
		return { error: "Invitation sent, but the account role could not be saved. Check the latest database migration.", status: 500 };
	}

	return { userId, invited, createdWithPassword };
}