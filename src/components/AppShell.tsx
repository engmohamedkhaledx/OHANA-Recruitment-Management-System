"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import { supabaseBrowser } from "@/lib/supabase";

const AUTH_REQUEST_TIMEOUT_MS = 15_000;

function withTimeout<T>(request: PromiseLike<T>): Promise<T> {
 return new Promise((resolve, reject) => {
  const timeout = window.setTimeout(
   () => reject(new Error("The security check timed out. Check your connection and try again.")),
   AUTH_REQUEST_TIMEOUT_MS
  );
  Promise.resolve(request).then(
   (result) => {
    window.clearTimeout(timeout);
    resolve(result);
   },
   (error: unknown) => {
    window.clearTimeout(timeout);
    reject(error);
   }
  );
 });
}

export default function AppShell({children}:{children:React.ReactNode}) {
 const [email,setEmail]=useState(""); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [retryCount,setRetryCount]=useState(0); const router=useRouter();
 useEffect(()=>{
  let cancelled=false;
  let redirecting=false;

  async function checkAccess() {
   try {
    const db=supabaseBrowser();
    const {data:{user},error:authError}=await withTimeout(db.auth.getUser());
    if(authError)throw new Error(authError.message);
    if(!user){redirecting=true;router.replace("/login");return;}

    const {data:profile,error:profileError}=await withTimeout(db.from("profiles").select("is_active").eq("id",user.id).maybeSingle());
    if(profileError)throw new Error(profileError.message);
    if(!profile?.is_active){
     const {error:signOutError}=await withTimeout(db.auth.signOut());
     if(signOutError)throw new Error(signOutError.message);
     redirecting=true;
     router.replace("/login?reason=inactive");
     return;
    }

    if(!cancelled)setEmail(user.email||"");
   } catch (error) {
    if(!cancelled)setError(error instanceof Error?error.message:"Unable to verify your account. Please try again.");
   } finally {
    if(!cancelled&&!redirecting)setLoading(false);
   }
  }

  void checkAccess();
  return ()=>{cancelled=true;};
 },[retryCount,router]);
 if(loading)return <div className="min-h-screen grid place-items-center text-sm text-neutral-500">Loading secure workspace…</div>;
 if(error)return <main className="min-h-screen grid place-items-center bg-neutral-50 p-6"><section className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm"><h1 className="text-xl font-semibold">Unable to verify secure workspace</h1><p className="mt-3 break-words text-sm text-neutral-600">{error}</p><div className="mt-6 flex justify-center gap-3"><button onClick={()=>{setError("");setLoading(true);setRetryCount(count=>count+1);}} className="rounded-xl bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white">Try again</button><button onClick={()=>router.replace("/login")} className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold">Sign in</button></div></section></main>;
 return <div className="min-h-screen flex"><Sidebar email={email}/><main className="min-w-0 flex-1 p-7 lg:p-10"><div className="max-w-[1400px] mx-auto">{children}</div></main></div>;
}
