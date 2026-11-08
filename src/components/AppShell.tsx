"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Sidebar from "./Sidebar";
import { supabaseBrowser } from "@/lib/supabase";
import { canAccessPage } from "@/lib/access";
import type { AppRole } from "@/lib/types";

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
 const [email,setEmail]=useState(""); const [role,setRole]=useState<AppRole|null>(null); const [checkedPath,setCheckedPath]=useState(""); const [loading,setLoading]=useState(true); const [error,setError]=useState(""); const [retryCount,setRetryCount]=useState(0); const router=useRouter(); const pathname=usePathname();
 useEffect(()=>{
  let cancelled=false;
  let redirecting=false;
   setLoading(true);
   setError("");

   async function checkAccess() {
   try {
    const db=supabaseBrowser();
    const {data:{user},error:authError}=await withTimeout(db.auth.getUser());
    if(authError)throw new Error(authError.message);
    if(!user){redirecting=true;router.replace("/login");return;}

    const {data:profile,error:profileError}=await withTimeout(db.from("profiles").select("is_active,role").eq("id",user.id).maybeSingle());
    if(profileError)throw new Error(profileError.message);
    if(!profile?.is_active){
     const {error:signOutError}=await withTimeout(db.auth.signOut());
     if(signOutError)throw new Error(signOutError.message);
     redirecting=true;
     router.replace("/login?reason=inactive");
     return;
    }

    if(!profile.role)throw new Error("Your account does not have an assigned role. Contact the system administrator.");
    if(!canAccessPage(profile.role as AppRole,pathname)){
     redirecting=true;
     router.replace("/");
     return;
    }

    if(!cancelled){setEmail(user.email||"");setRole(profile.role as AppRole);setCheckedPath(pathname);}
   } catch (error) {
    if(!cancelled)setError(error instanceof Error?error.message:"Unable to verify your account. Please try again.");
   } finally {
    if(!cancelled&&!redirecting)setLoading(false);
   }
  }

  void checkAccess();
  return ()=>{cancelled=true;};
 },[retryCount,router,pathname]);
 if(error)return <main className="min-h-screen grid place-items-center bg-neutral-50 p-6"><section className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-sm"><h1 className="text-xl font-semibold">Unable to verify secure workspace</h1><p className="mt-3 break-words text-sm text-neutral-600">{error}</p><div className="mt-6 flex justify-center gap-3"><button onClick={()=>{setError("");setLoading(true);setRetryCount(count=>count+1);}} className="rounded-xl bg-[#8f172b] px-4 py-2.5 text-sm font-semibold text-white">Try again</button><button onClick={()=>router.replace("/login")} className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-semibold">Sign in</button></div></section></main>;
 if(loading||!role||checkedPath!==pathname||!canAccessPage(role,pathname))return <div className="min-h-screen grid place-items-center text-sm text-neutral-500">Loading secure workspace…</div>;
 return <div className="min-h-screen lg:flex"><Sidebar email={email} role={role!}/><main className="min-w-0 flex-1 px-4 py-5 sm:px-6 sm:py-7 lg:px-8 xl:px-10"><div className="mx-auto w-full max-w-[1400px] min-w-0">{children}</div></main></div>;
}
