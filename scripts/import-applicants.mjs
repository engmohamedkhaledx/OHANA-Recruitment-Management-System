import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { parse } from "csv-parse/sync";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceRoleKey) {
	console.error("Missing required environment variables: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
	process.exit(1);
}

const db = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
const csvPath = new URL("../data/applicants-import.csv", import.meta.url);

function safeErrorMessage(error) {
	const message =
		error && typeof error === "object" && "message" in error && typeof error.message === "string"
			? [error.message, error.details, error.hint, error.code ? `Code: ${error.code}` : ""]
				.filter(Boolean)
				.join(" ")
			: error instanceof Error
				? error.message
				: String(error);
	return message.replaceAll(serviceRoleKey, "[REDACTED]");
}

function value(row, column) {
	return String(row[column] ?? "").trim();
}

let rows;
try {
	const csv = fs.readFileSync(csvPath, "utf8");
	const headers = [];
	rows = parse(csv, {
		columns: (columns) => {
			headers.push(...columns);
			return columns;
		},
		skip_empty_lines: true,
		bom: true,
		trim: true,
	});

	for (const requiredColumn of ["Application ID", "Full Name"]) {
		if (!headers.includes(requiredColumn)) {
			throw new Error(`CSV is missing the required column "${requiredColumn}".`);
		}
	}
} catch (error) {
	console.error(`Unable to read or parse ${csvPath.pathname}: ${safeErrorMessage(error)}`);
	process.exit(1);
}

let imported = 0;
let skipped = 0;
let failed = 0;

for (const [index, row] of rows.entries()) {
	const applicationId = value(row, "Application ID");
	const fullName = value(row, "Full Name");
	const sourceRow = index + 2;

	if (!applicationId || !fullName) {
		failed += 1;
		console.error(`CSV row ${sourceRow}: Application ID and Full Name are required.`);
		continue;
	}

	const applicant = {
		application_id: applicationId,
		full_name: fullName,
		email: value(row, "Email") || null,
		phone: value(row, "Phone") || null,
		university_id: value(row, "University ID") || null,
		faculty: value(row, "Faculty") || null,
		level: value(row, "Level") || null,
		preferred_department: value(row, "Preferred Department") || null,
		second_choice_department: value(row, "Second Choice Department") || null,
		previous_experience: value(row, "Previous Experience") || null,
		why_join: value(row, "Why Join OHANA") || null,
		source_created_at: value(row, "Created At") || null,
		status: "new",
	};

	try {
		const { data, error } = await db
			.schema("public")
			.from("applicants")
			.upsert(applicant, { onConflict: "application_id", ignoreDuplicates: true })
			.select("id");

		if (error) {
			failed += 1;
			console.error(`CSV row ${sourceRow}: ${safeErrorMessage(error)}`);
		} else if (data?.length) {
			imported += 1;
		} else {
			skipped += 1;
		}
	} catch (error) {
		failed += 1;
		console.error(`CSV row ${sourceRow}: ${safeErrorMessage(error)}`);
	}
}

console.log(`Import complete: ${imported} imported, ${skipped} skipped (duplicate Application IDs), ${failed} failed.`);
if (failed > 0) process.exitCode = 1;
