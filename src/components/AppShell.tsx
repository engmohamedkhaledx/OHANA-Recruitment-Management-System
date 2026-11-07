"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import { supabaseBrowser } from "@/lib/supabase";
export default function AppShell({children}:{children:React.ReactNode}) {
 const [email,setEmail]=useState(""); const [loading,setLoading]=useState(true); const router=useRouter();
 useEffect(()=>{(async()=>{const db=supabaseBrowser();const {data:{user}}=await db.auth.getUser();if(!user){router.replace("/login");return;}const {data:profile}=await db.from("profiles").select("is_active").eq("id",user.id).maybeSingle();if(!profile?.is_active){await db.auth.signOut();router.replace("/login");return;}setEmail(user.email||"");setLoading(false);})();},[router]);
 if(loading)return <div className="min-h-screen grid place-items-center text-sm text-neutral-500">Loading secure workspace…</div>;
 return <div className="min-h-screen flex"><Sidebar email={email}/><main className="min-w-0 flex-1 p-7 lg:p-10"><div className="max-w-[1400px] mx-auto">{children}</div></main></div>;
}
