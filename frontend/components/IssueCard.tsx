"use client";
import type {Issue} from "./api";
import {pretty,color} from "./api";
import {MapPin,ArrowUpRight,ThumbsUp} from "lucide-react";

export default function IssueCard({issue,open}:{issue:Issue;open:(id:string)=>void}){
 const statusColor=color(issue.status);
 return (
  <button
   onClick={()=>open(issue.id)}
   className="group panel text-left p-5 w-full hover:border-[#3D5A80] hover:shadow-xl transition-all duration-200 flex flex-col justify-between"
  >
   <div>
    <div className="flex items-center justify-between gap-2">
     <span className="text-[11px] font-extrabold tracking-wide px-2.5 py-1 rounded-full bg-[#E0FBFC] text-[#3D5A80] dark:bg-[#3D5A80]/40 dark:text-[#E0FBFC]">
      {issue.code}
     </span>
     <span className="p-1.5 rounded-lg bg-[#f2f8fc] text-[#3D5A80] group-hover:bg-[#EE6C4D] group-hover:text-white dark:bg-[#3D5A80]/30 dark:text-[#98C1D9] transition-colors">
      <ArrowUpRight size={15}/>
     </span>
    </div>
    <div className="font-bold text-[#293241] mt-3.5 text-[16px] leading-snug dark:text-[#E0FBFC] line-clamp-2 group-hover:text-[#3D5A80] dark:group-hover:text-[#98C1D9] transition-colors">
     {issue.title}
    </div>
    <div className="text-xs muted mt-2 line-clamp-2 leading-relaxed">{issue.description}</div>
    <div className="flex items-center gap-1.5 mt-4 text-xs muted">
     <MapPin size={13} className="text-[#EE6C4D] shrink-0"/>
     <span className="truncate">{issue.address||"Pune, Maharashtra"}</span>
    </div>
   </div>
   <div className="flex items-center justify-between mt-5 pt-4 border-t border-[#98C1D9]/25">
    <span
     className="text-xs font-bold rounded-full px-3 py-1"
     style={{background:statusColor+"1a",color:statusColor}}
    >
     {pretty(issue.status)}
    </span>
    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#3D5A80] dark:text-[#98C1D9] bg-[#E0FBFC]/70 dark:bg-[#3D5A80]/30 px-2.5 py-1 rounded-full">
     <ThumbsUp size={13}/>{issue._count.upvotes}
    </span>
   </div>
  </button>
 );
}
