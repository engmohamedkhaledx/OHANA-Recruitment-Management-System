"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { LayoutDashboard, Users, CalendarDays, Building2, BarChart3, Settings, LogOut, ShieldCheck } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase";
const nav = [
  {href:"/",label:"Overview",icon:LayoutDashboard},
  {href:"/applicants",label:"Applicants",icon:Users},
  {href:"/interviews",label:"Interviews",icon:CalendarDays},
  {href:"/departments",label:"Departments",icon:Building2},
  {href:"/reports",label:"Reports",icon:BarChart3},
  {href:"/team",label:"Team & access",icon:ShieldCheck},
];
export default function Sidebar({email}:{email:string}) {
 const path=usePathname();
 const router=useRouter();
 const [signingOut,setSigningOut]=useState(false);
 const [signOutError,setSignOutError]=useState("");
 async function signOut(){
  setSigningOut(true);
  setSignOutError("");
  try{
   const {error}=await supabaseBrowser().auth.signOut();
   if(error)throw error;
   router.replace("/login");
   router.refresh();
  }catch(error){
   setSignOutError(error instanceof Error?error.message:"Unable to sign out. Please try again.");
   setSigningOut(false);
  }
 }
 return <aside className="w-[250px] shrink-0 bg-[#171717] text-white min-h-screen p-5 flex flex-col">
  <div className="flex items-center gap-3 px-2 py-3 mb-9">
   <div className="w-10 h-10 rounded-xl bg-[#8f172b] flex items-center justify-center font-black tracking-widest">O</div>
   <div><div className="font-bold tracking-[.18em]">OHANA</div><div className="text-[10px] text-[#c8b68d] tracking-[.16em]">RECRUITMENT 26/27</div></div>
  </div>
  <div className="text-[10px] uppercase tracking-[.2em] text-white/35 px-3 mb-3">Workspace</div>
  <nav className="space-y-1">{nav.map(n=>{const I=n.icon;return <Link key={n.href} href={n.href} className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition ${path===n.href?"bg-[#8f172b] text-white":"text-white/65 hover:bg-white/8 hover:text-white"}`}><I size={17}/>{n.label}</Link>})}</nav>
  <div className="mt-auto border-t border-white/10 pt-4">
   <div className="px-3 mb-3"><div className="text-xs text-white/80 truncate">{email}</div><div className="text-[10px] text-white/35 mt-1">Signed in</div></div>
   {signOutError&&<p role="alert" className="px-3 mb-2 break-words text-xs text-red-300">{signOutError}</p>}
   <button disabled={signingOut} onClick={signOut} className="w-full flex items-center gap-3 px-3 py-3 text-sm text-white/55 hover:text-white disabled:opacity-50"><LogOut size={17}/>{signingOut?"Signing out…":"Sign out"}</button>
  </div>
 </aside>
}
