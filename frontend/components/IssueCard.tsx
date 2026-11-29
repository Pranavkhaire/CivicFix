"use client";
import type {Issue} from "./api";import {pretty,color,API} from "./api";import {MapPin,ArrowUpRight,ThumbsUp,Clock3} from "lucide-react";
export default function IssueCard({issue,open}:{issue:Issue;open:(id:string)=>void}){
 return <button onClick={()=>open(issue.id)} className="panel text-left p-5 w-full hover:shadow-lg transition-shadow">
 <div className="flex items-center justify-between gap-2"><span className="text-[11px] font-extrabold tracking-wide text-emerald">{issue.code}</span><ArrowUpRight size={17}/></div>
 <div className="font-bold text-ink mt-3 text-[16px] dark:text-white line-clamp-2">{issue.title}</div>
 <div className="text-xs muted mt-2 line-clamp-2">{issue.description}</div>
 <div className="flex items-center gap-2 mt-4 text-xs muted"><MapPin size={13}/>{issue.address||"Pune, Maharashtra"}</div>
 <div className="flex items-center justify-between mt-5 pt-4 border-t border-slate-100"><span className="text-xs font-bold rounded-full px-3 py-1" style={{background:color(issue.status)+"1a",color:color(issue.status)}}>{pretty(issue.status)}</span><span className="flex items-center gap-1 text-xs muted"><ThumbsUp size={14}/>{issue._count.upvotes}</span></div>
 </button>;
}
