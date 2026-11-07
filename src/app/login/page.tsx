"use client";
import {useState} from "react";
import {supabaseBrowser} from "@/lib/supabase";
export default function Login(){
 const [email,setEmail]=useState("");const [password,setPassword]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);
 async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");const {error}=await supabaseBrowser().auth.signInWithPassword({email,password});if(error)setError(error.message);else location.href="/";setBusy(false);}
 return <main className="min-h-screen grid lg:grid-cols-2 bg-white">
  <section className="hidden lg:flex bg-[#171717] text-white p-16 flex-col justify-between"><div className="flex items-center gap-3"><div className="w-12 h-12 bg-[#8f172b] rounded-xl grid place-items-center text-xl font-black">O</div><div className="font-bold tracking-[.2em]">OHANA</div></div><div><div className="text-[#c5a66b] text-xs tracking-[.3em] mb-5">ONE TEAM. ONE VISION. ONE FAMILY.</div><h1 className="text-5xl font-semibold leading-tight max-w-lg">Build the team that builds the future.</h1><p className="text-white/45 mt-6 max-w-md leading-7">A single workspace for applicant tracking, panel interviews, evaluation and recruitment decisions.</p></div><div className="text-xs text-white/30">OHANA Recruitment · 2026/2027</div></section>
  <section className="flex items-center justify-center p-8"><form onSubmit={submit} className="w-full max-w-md"><div className="text-[#8f172b] text-xs font-bold tracking-[.2em] mb-3">OHANA RECRUITMENT</div><h2 className="text-3xl font-semibold">Welcome back</h2><p className="text-sm text-neutral-500 mt-2 mb-9">Sign in to access your recruitment workspace.</p>
   <label className="block text-sm font-medium mb-2">Email address</label><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-4 py-3 outline-none focus:border-[#8f172b] mb-5" placeholder="name@ohana.com"/>
   <label className="block text-sm font-medium mb-2">Password</label><input required type="password" value={password} onChange={e=>setPassword(e.target.value)} className="w-full border border-neutral-200 rounded-xl px-4 py-3 outline-none focus:border-[#8f172b] mb-5" placeholder="••••••••"/>
   {error&&<p className="text-sm text-red-700 mb-4">{error}</p>}<button disabled={busy} className="w-full bg-[#8f172b] text-white rounded-xl py-3 font-semibold disabled:opacity-60">{busy?"Signing in…":"Sign in"}</button>
   <p className="text-xs text-neutral-400 mt-6 text-center">Access is invitation-only. Contact the system administrator if you need an account.</p>
  </form></section>
 </main>
}
