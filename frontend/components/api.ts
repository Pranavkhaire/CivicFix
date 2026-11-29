export const API=process.env.NEXT_PUBLIC_API_URL||"http://localhost:4000";
export type User={id:string;name:string;email:string;role:"CITIZEN"|"AUTHORITY"|"ADMIN";departmentId:string|null;wardId:string|null};
export type Category={id:string;name:string;slug:string;departmentId:string|null};
export type Issue={id:string;code:string;title:string;description:string;status:string;severity:number;safetyRisk:boolean;latitude:number;longitude:number;address?:string;createdAt:string;updatedAt:string;resolvedAt?:string;resolutionNote?:string;departmentId?:string;authorId?:string;categoryId:string;category:{name:string};department?:{name:string};ward?:{name:string};images:{id:string;isResolution:boolean;publicApproved?:boolean}[];_count:{upvotes:number;follows:number};priorityScore:number;priorityLevel:string;history?:{id:string;status:string;note?:string;createdAt:string}[];comments?:{id:string;body:string;createdAt:string;author:{name:string;role?:string;department?:{name:string}}}[]};
export async function request<T=any>(route:string,options:RequestInit={}):Promise<T>{
 const r=await fetch(API+route,{credentials:"include",...options,headers:{...(options.body&&!(options.body instanceof FormData)?{"Content-Type":"application/json"}:{}),...(options.headers||{})},cache:"no-store"});
 const body=await r.json().catch(()=>({}));if(!r.ok)throw new Error(body.error||"Request failed");return body as T;
}
export const pretty=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,m=>m.toUpperCase());
export function color(status:string){return ["RESOLVED","VERIFIED"].includes(status)?"#0f8b68":status==="IN_PROGRESS"?"#2563eb":status==="REJECTED"?"#64748b":"#ef9238";}
