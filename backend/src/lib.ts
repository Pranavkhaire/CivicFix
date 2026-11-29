import { Status } from "@prisma/client";
export function priority(severity:number, votes:number, days:number, safety:boolean) {
 return Math.min(100, Math.round(Math.max(0,Math.min(5,severity))*8 + Math.min(Math.max(votes,0),50)*.4 + Math.min(Math.max(days,0),10)*2 +(safety?20:0)));
}
export function level(score:number) {return score>=75?"Critical":score>=50?"High":score>=25?"Medium":"Low";}
export const transitions:Record<Status,Status[]> = {
 SUBMITTED:["UNDER_REVIEW","ASSIGNED","REJECTED"],
 UNDER_REVIEW:["ASSIGNED","REJECTED"],
 ASSIGNED:["IN_PROGRESS","REJECTED"],
 IN_PROGRESS:["RESOLVED"],
 RESOLVED:["VERIFIED","REOPENED"],
 VERIFIED:[],
 REOPENED:["ASSIGNED","IN_PROGRESS"],
 REJECTED:[]
};
export function canTransition(from:Status,to:Status){return transitions[from].includes(to);}
export function haversine(a:number,b:number,c:number,d:number) {
 const r=Math.PI/180, x=(c-a)*r, y=(d-b)*r;
 const h=Math.sin(x/2)**2+Math.cos(a*r)*Math.cos(c*r)*Math.sin(y/2)**2;
 return 6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
