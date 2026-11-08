"use client";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

export default function SetupAdminPage() {
	const [available, setAvailable] = useState<boolean | null>(null);
	const [fullName, setFullName] = useState("");
	const [email, setEmail] = useState("");
	const [token, setToken] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [success, setSuccess] = useState("");

	useEffect(() => {
		fetch("/api/setup/initial-super-admin", { cache: "no-store" })
			.then(async (response) => {
				const data = await response.json();
				if (!response.ok) throw new Error(data.error ?? "Could not check setup status.");
				setAvailable(data.available === true);
			})
			.catch((requestError: unknown) => {
				setError(requestError instanceof Error ? requestError.message : "Could not check setup status.");
				setAvailable(false);
			});
	}, []);

	async function submit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setBusy(true);
		setError("");
		setSuccess("");
		try {
			const response = await fetch("/api/setup/initial-super-admin", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ fullName, email, token }),
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error ?? "Could not send the invitation.");
			setSuccess(data.message);
			setToken("");
		} catch (requestError) {
			setError(requestError instanceof Error ? requestError.message : "Could not send the invitation.");
		} finally {
			setBusy(false);
		}
	}

	return <main className="min-h-screen bg-[#f7f5f3] px-5 py-12">
		<div className="mx-auto max-w-lg">
			<p className="text-xs font-bold tracking-[.2em] text-[#8f172b]">OHANA RECRUITMENT</p>
			<h1 className="mt-3 text-2xl font-semibold sm:text-3xl">Initial super admin</h1>
			<p className="mt-2 text-sm text-neutral-500">Create the first trusted administrator by invitation.</p>

			{available === null && <p className="mt-8 text-sm text-neutral-500">Checking setup status…</p>}
			{available === false && <section className="mt-8 rounded-xl border border-[#ece8e5] bg-white p-4 sm:p-6">
				<p className="font-semibold">Initial setup is unavailable or already complete.</p>
				<p className="mt-2 text-sm text-neutral-500">Sign in with an existing super admin to invite more accounts.</p>
				<Link href="/login" className="mt-5 inline-flex rounded-lg bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white">Go to sign in</Link>
			</section>}

			{available && <form onSubmit={submit} className="mt-8 space-y-4 rounded-xl border border-[#ece8e5] bg-white p-4 sm:p-6">
				<label className="block text-sm font-medium">Administrator name
					<input required maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" />
				</label>
				<label className="block text-sm font-medium">Administrator email
					<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" />
				</label>
				<label className="block text-sm font-medium">One-time setup token
					<input required type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} className="mt-2 w-full rounded-lg border border-neutral-200 px-3 py-2.5 outline-none focus:border-[#8f172b]" />
				</label>
				{error && <p role="alert" className="text-sm text-red-700">{error}</p>}
				{success && <p role="status" className="text-sm text-green-700">{success}</p>}
				<button disabled={busy || Boolean(success)} className="w-full rounded-lg bg-[#8f172b] px-4 py-3 text-sm font-semibold text-white disabled:opacity-60">
					{busy ? "Sending invitation…" : "Send super admin invitation"}
				</button>
				<p className="text-xs text-neutral-500">The invitation is emailed. Remove the setup token from the server environment after the first super admin is created.</p>
			</form>}

			{error && available === false && <p role="alert" className="mt-4 text-sm text-red-700">{error}</p>}
		</div>
	</main>;
}