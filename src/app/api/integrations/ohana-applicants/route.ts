import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createServiceRoleClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

type IncomingApplicant = {
  application_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  university_id: string | null;
  faculty: string | null;
  level: string | null;
  preferred_department: string | null;
  second_choice_department: string | null;
  previous_experience: string | null;
  why_join: string | null;
  source_created_at: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readText(
  body: Record<string, unknown>,
  field: string,
  required = false,
): string | null | undefined {
  const value = body[field];
  if (value === null && !required) return null;
  if (
    typeof value !== "string" ||
    (required && !value.trim())
  ) {
    return undefined;
  }
  return value;
}

function parseApplicant(value: unknown): IncomingApplicant | null {
  if (!isRecord(value)) return null;

  const applicationId = readText(value, "application_id", true);
  const fullName = readText(value, "full_name", true);
  const email = readText(value, "email", true);
  const phone = readText(value, "phone", true);
  const universityId = readText(value, "university_id", true);
  const faculty = readText(value, "faculty", true);
  const level = readText(value, "level", true);
  const preferredDepartment = readText(value, "preferred_department", true);
  const secondChoiceDepartment = readText(value, "second_choice_department");
  const previousExperience = readText(value, "previous_experience");
  const whyJoin = readText(value, "why_join", true);
  const sourceCreatedAt = readText(value, "source_created_at");

  if (
    typeof applicationId !== "string" ||
    !applicationId.trim() ||
    typeof fullName !== "string" ||
    fullName.trim().length < 2 ||
    typeof email !== "string" ||
    typeof phone !== "string" ||
    phone.trim().length < 7 ||
    typeof universityId !== "string" ||
    universityId.trim().length < 2 ||
    typeof faculty !== "string" ||
    faculty.trim().length < 2 ||
    typeof level !== "string" ||
    !level.trim() ||
    typeof preferredDepartment !== "string" ||
    preferredDepartment.trim().length < 2 ||
    secondChoiceDepartment === undefined ||
    previousExperience === undefined ||
    typeof whyJoin !== "string" ||
    whyJoin.trim().length < 20 ||
    sourceCreatedAt === undefined
  ) {
    return null;
  }

  return {
    application_id: applicationId,
    full_name: fullName,
    email,
    phone,
    university_id: universityId,
    faculty,
    level,
    preferred_department: preferredDepartment,
    second_choice_department: secondChoiceDepartment,
    previous_experience: previousExperience,
    why_join: whyJoin,
    source_created_at: sourceCreatedAt,
  };
}

function hasValidSecret(request: Request, expectedSecret: string): boolean {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(authorization.slice("Bearer ".length));
  const expected = Buffer.from(expectedSecret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export async function POST(request: Request) {
  const expectedSecret = process.env.OHANA_SOURCE_SYNC_SECRET;
  if (!expectedSecret || expectedSecret.length < 32) {
    console.error("OHANA_SOURCE_SYNC_SECRET is missing or invalid.");
    return NextResponse.json({ error: "Integration is not configured." }, { status: 500 });
  }
  if (!hasValidSecret(request, expectedSecret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid application payload." }, { status: 400 });
  }
  const applicant = parseApplicant(body);
  if (!applicant) {
    return NextResponse.json({ error: "Invalid application payload." }, { status: 400 });
  }

  try {
    const { error } = await createServiceRoleClient()
      .schema("public")
      .from("applicants")
      .upsert(applicant, { onConflict: "application_id", ignoreDuplicates: true });

    if (error) {
      console.error("Could not insert a public-site applicant into the tracker:", error);
      return NextResponse.json({ error: "Could not save the application in the tracker." }, { status: 500 });
    }
  } catch (error) {
    console.error("Tracker applicant receiver failed:", error);
    return NextResponse.json({ error: "Could not save the application in the tracker." }, { status: 500 });
  }

  console.info("Tracker accepted a public application sync request.");
  return NextResponse.json({ status: "accepted" });
}
