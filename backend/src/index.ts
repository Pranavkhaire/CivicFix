import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import multer from "multer";
import sharp from "sharp";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { z, ZodError } from "zod";
import { Prisma, Status } from "@prisma/client";
import { prisma } from "./db.js";
import { env } from "./env.js";
import { authenticate, requireUser, requireRole, setSession, COOKIE } from "./auth.js";
import { priority, level, haversine, canTransition } from "./lib.js";
import { isEmailConfigured, notifyIssueStakeholders } from "./mailer.js";
const app=express();
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({origin:env.FRONTEND_URL,credentials:true}));
app.use(express.json({limit:"1mb"}));
app.use(cookieParser());
app.use(authenticate);
app.use("/api",rateLimit({windowMs:60_000,limit:150,standardHeaders:"draft-7",legacyHeaders:false}));
app.use((req,res,next)=>{
 if(["POST","PUT","PATCH","DELETE"].includes(req.method)){
   const origin=req.headers.origin;
   if(origin && origin!==env.FRONTEND_URL){res.status(403).json({error:"Cross-site request blocked"});return;}
 }
 next();
});
const asyncRoute=(fn:(req:express.Request,res:express.Response)=>Promise<unknown>):express.RequestHandler=>(req,res,next)=>{Promise.resolve(fn(req,res)).catch(next);};
const userSelect={id:true,name:true,email:true,role:true,departmentId:true,wardId:true} as const;
const complaintInclude={category:true,department:true,ward:true,images:{where:{publicApproved:true},select:{id:true,isResolution:true}},_count:{select:{upvotes:true,follows:true}}} as const;
function publicIssue(c:any) {
 const days=Math.max(0,(Date.now()-new Date(c.createdAt).getTime())/86400000);
 return {...c,priorityScore:priority(c.severity,c._count?.upvotes??0,days,c.safetyRisk),priorityLevel:level(priority(c.severity,c._count?.upvotes??0,days,c.safetyRisk))};
}
const loginSchema=z.object({email:z.string().email().transform(s=>s.toLowerCase()),password:z.string().min(8)});
app.get("/api/health",(_req,res)=>res.json({ok:true,name:"CivicFix API",mode:"municipal demo",emailConfigured:isEmailConfigured()}));
app.post("/api/auth/register",asyncRoute(async(req,res)=>{
 const body=loginSchema.extend({name:z.string().trim().min(2).max(80),accountType:z.enum(["CITIZEN","AUTHORITY"]).default("CITIZEN"),departmentId:z.string().optional(),categoryId:z.string().optional()}).parse(req.body);
 if(await prisma.user.findUnique({where:{email:body.email}})){res.status(409).json({error:"Email already in use"});return;}
 let resolvedDeptId:string|null=null;
 if(body.accountType==="AUTHORITY"){
  if(body.categoryId){
   const cat=await prisma.issueCategory.findUnique({where:{id:body.categoryId}});
   resolvedDeptId=cat?.departmentId??null;
  }else if(body.departmentId){
   resolvedDeptId=body.departmentId;
  }
  if(!resolvedDeptId||!await prisma.department.findUnique({where:{id:resolvedDeptId}})){res.status(400).json({error:"Select a valid category or department"});return;}
 }
 const user=await prisma.user.create({data:{email:body.email,name:body.name,passwordHash:await bcrypt.hash(body.password,12),departmentId:resolvedDeptId},select:userSelect});
 setSession(res,user.id);res.status(201).json({user});
}));
app.post("/api/auth/login",asyncRoute(async(req,res)=>{
 const body=loginSchema.extend({portal:z.enum(["CITIZEN","AUTHORITY","ADMIN"]).optional()}).parse(req.body);
 const found=await prisma.user.findUnique({where:{email:body.email}});
 if(!found||!(await bcrypt.compare(body.password,found.passwordHash))){res.status(401).json({error:"Invalid email or password"});return;}
 if(body.portal&&found.role!==body.portal){res.status(403).json({error:found.role==="CITIZEN"&&found.departmentId&&body.portal==="AUTHORITY"?"Authority approval is pending. Contact your administrator.":"This account does not belong to the selected portal."});return;}
 setSession(res,found.id);res.json({user:{id:found.id,name:found.name,email:found.email,role:found.role,departmentId:found.departmentId,wardId:found.wardId}});
}));
app.post("/api/auth/logout",(_req,res)=>{res.clearCookie(COOKIE,{path:"/"});res.json({ok:true});});
app.get("/api/auth/me",(req,res)=>res.json({user:req.user??null}));
app.patch("/api/auth/me",requireUser,asyncRoute(async(req,res)=>{const body=z.object({name:z.string().trim().min(2).max(80)}).parse(req.body);const user=await prisma.user.update({where:{id:req.user!.id},data:{name:body.name},select:userSelect});res.json({user});}));
app.get("/api/categories",asyncRoute(async(_req,res)=>res.json({items:await prisma.issueCategory.findMany({where:{active:true},orderBy:{name:"asc"}})})));
app.get("/api/departments",asyncRoute(async(_req,res)=>res.json({items:await prisma.department.findMany({orderBy:{name:"asc"}})})));
app.get("/api/wards",asyncRoute(async(_req,res)=>res.json({items:await prisma.ward.findMany({orderBy:{name:"asc"}})})));
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1},fileFilter:(_req,file,cb)=>cb(null,["image/jpeg","image/png","image/webp","image/heic","image/heif"].includes(file.mimetype))});
const uploadDir=path.resolve(process.cwd(),"uploads");
app.post("/api/uploads",requireUser,upload.single("image"),asyncRoute(async(req,res)=>{
 if(!req.file){res.status(400).json({error:"Upload a supported image under 8 MB"});return;}
 const key=randomUUID()+".jpg";
 const output=await sharp(req.file.buffer,{limitInputPixels:25_000_000}).rotate().resize({width:1600,withoutEnlargement:true}).jpeg({quality:82}).toBuffer();
 await mkdir(uploadDir,{recursive:true});await writeFile(path.join(uploadDir,key),output);
 const image=await prisma.complaintImage.create({data:{ownerId:req.user!.id,fileKey:key,mime:"image/jpeg"}});
 res.status(201).json({imageId:image.id});
}));
app.get("/api/images/:id",asyncRoute(async(req,res)=>{
 const image=await prisma.complaintImage.findUnique({where:{id:req.params.id},include:{complaint:{select:{authorId:true,departmentId:true}}}});
 if(!image){res.status(404).end();return;}
 const allowed=image.publicApproved || !!req.user&&(req.user.role==="ADMIN"||image.ownerId===req.user.id||(req.user.role==="AUTHORITY"&&image.complaint?.departmentId===req.user.departmentId));
 if(!allowed){res.status(403).json({error:"Image awaiting privacy review"});return;}
 try{const data=await readFile(path.join(uploadDir,path.basename(image.fileKey)));res.set("Content-Type",image.mime);res.set("Cache-Control","private, max-age=300");res.send(data);}catch{res.status(404).end();}
}));
const aiShape=z.object({
 category:z.string(),title:z.string().min(4),description:z.string().min(10),
 severity:z.number().int().min(1).max(5),confidence:z.number().min(0).max(1),
 safetyRisk:z.boolean(),department:z.string(),observations:z.array(z.string())
});
app.post("/api/ai/analyze",requireUser,asyncRoute(async(req,res)=>{
 const {imageId}=z.object({imageId:z.string()}).parse(req.body);
 const image=await prisma.complaintImage.findFirst({where:{id:imageId,ownerId:req.user!.id}});
 if(!image){res.status(404).json({error:"Image not found"});return;}
 if(!env.GEMINI_API_KEY){res.status(503).json({error:"Gemini is not configured. Continue with manual reporting.",manualFallback:true});return;}
 const categories=(await prisma.issueCategory.findMany({where:{active:true},select:{name:true}})).map(c=>c.name);
 const bytes=await readFile(path.join(uploadDir,image.fileKey));
 const prompt="Analyze a municipal infrastructure image. Reply ONLY valid JSON keys category,title,description,severity (1-5),confidence (0-1),safetyRisk (boolean),department,observations (string array). Choose category from: "+categories.join(", ")+". Only assert visible facts; flag uncertainty.";
 const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key="+encodeURIComponent(env.GEMINI_API_KEY),{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({contents:[{parts:[{text:prompt},{inline_data:{mime_type:"image/jpeg",data:bytes.toString("base64")}}]}],generationConfig:{responseMimeType:"application/json"}})
 });
 if(!response.ok){res.status(502).json({error:"AI unavailable; report manually.",manualFallback:true});return;}
 const raw=await response.json() as any;
 const text=raw?.candidates?.[0]?.content?.parts?.[0]?.text;
 if(!text){res.status(502).json({error:"AI returned no analysis",manualFallback:true});return;}
 let parsed;try{parsed=aiShape.parse(JSON.parse(text));}catch{res.status(502).json({error:"AI response failed validation",manualFallback:true});return;}
 res.json({analysis:parsed,source:"gemini",requiresConfirmation:true});
}));
const issueInput=z.object({
 title:z.string().trim().min(5).max(140),description:z.string().trim().min(15).max(4000),
 categoryId:z.string(),severity:z.number().int().min(1).max(5),safetyRisk:z.boolean().default(false),
 latitude:z.number().min(-90).max(90),longitude:z.number().min(-180).max(180),
 address:z.string().max(250).optional(),wardId:z.string().optional(),imageIds:z.array(z.string()).max(4).default([]),aiGenerated:z.boolean().default(false)
});
app.get("/api/issues/nearby",asyncRoute(async(req,res)=>{
 const q=z.object({latitude:z.coerce.number(),longitude:z.coerce.number(),categoryId:z.string(),radius:z.coerce.number().min(20).max(2000).default(100)}).parse(req.query);
 const candidates=await prisma.complaint.findMany({where:{categoryId:q.categoryId,status:{notIn:["VERIFIED","REJECTED"]},latitude:{gte:q.latitude-.025,lte:q.latitude+.025},longitude:{gte:q.longitude-.025,lte:q.longitude+.025}},include:complaintInclude,take:200});
 const items=candidates.map(c=>({...publicIssue(c),distanceMetres:Math.round(haversine(q.latitude,q.longitude,c.latitude,c.longitude))})).filter(c=>c.distanceMetres<=q.radius).sort((a,b)=>a.distanceMetres-b.distanceMetres);
 res.json({items});
}));
app.get("/api/issues",asyncRoute(async(req,res)=>{
 const q=z.object({status:z.nativeEnum(Status).optional(),categoryId:z.string().optional(),search:z.string().max(100).optional(),bbox:z.string().optional(),page:z.coerce.number().int().min(1).default(1),limit:z.coerce.number().int().min(1).max(1000).default(100)}).parse(req.query);
 const where:Prisma.ComplaintWhereInput={};
 if(q.status)where.status=q.status;if(q.categoryId)where.categoryId=q.categoryId;
 if(q.search)where.OR=[{title:{contains:q.search,mode:"insensitive"}},{code:{contains:q.search,mode:"insensitive"}},{address:{contains:q.search,mode:"insensitive"}}];
 if(q.bbox){const values=q.bbox.split(",").map(Number);if(values.length===4&&values.every(Number.isFinite)){const [south,west,north,east]=values;where.latitude={gte:south,lte:north};where.longitude={gte:west,lte:east};}}
 const [items,total]=await Promise.all([prisma.complaint.findMany({where,include:complaintInclude,orderBy:{createdAt:"desc"},skip:(q.page-1)*q.limit,take:q.limit}),prisma.complaint.count({where})]);
 res.json({items:items.map(publicIssue),total,page:q.page});
}));
app.get("/api/issues/:id",asyncRoute(async(req,res)=>{
 const c=await prisma.complaint.findFirst({where:{OR:[{id:req.params.id},{code:req.params.id}]},include:{...complaintInclude,history:{orderBy:{createdAt:"asc"},select:{id:true,status:true,note:true,createdAt:true}},comments:{orderBy:{createdAt:"desc"},include:{author:{select:{name:true,role:true,department:{select:{name:true}}}}}},images:true}});
 if(!c){res.status(404).json({error:"Complaint not found"});return;}
 const authorized=!!req.user&&(req.user.role==="ADMIN"||c.authorId===req.user.id||(req.user.role==="AUTHORITY"&&c.departmentId===req.user.departmentId));
 res.json({issue:{...publicIssue(c),images:c.images.filter(i=>i.publicApproved||authorized).map(i=>({id:i.id,isResolution:i.isResolution,publicApproved:i.publicApproved})),authorId:authorized?c.authorId:undefined},viewer:{hasUpvoted:req.user?!!await prisma.upvote.findUnique({where:{userId_complaintId:{userId:req.user.id,complaintId:c.id}}}):false,following:req.user?!!await prisma.follow.findUnique({where:{userId_complaintId:{userId:req.user.id,complaintId:c.id}}}):false}});
}));
app.post("/api/issues",requireRole("CITIZEN"),asyncRoute(async(req,res)=>{
 const body=issueInput.parse(req.body);
 const category=await prisma.issueCategory.findUnique({where:{id:body.categoryId}});
 if(!category?.active){res.status(400).json({error:"Select a valid issue category"});return;}
 if(body.wardId&&!await prisma.ward.findUnique({where:{id:body.wardId}})){res.status(400).json({error:"Invalid ward"});return;}
 const owned=await prisma.complaintImage.findMany({where:{id:{in:body.imageIds},ownerId:req.user!.id,complaintId:null}});
 if(owned.length!==new Set(body.imageIds).size){res.status(400).json({error:"Invalid or already-used images"});return;}
 const code="CF-"+new Date().getFullYear()+"-"+randomUUID().slice(0,8).toUpperCase();
 const {imageIds,...complaintData}=body;
 const issue=await prisma.$transaction(async tx=>{
  const c=await tx.complaint.create({data:{...complaintData,wardId:body.wardId||undefined,code,authorId:req.user!.id,departmentId:category.departmentId,status:category.departmentId?"ASSIGNED":"UNDER_REVIEW",slaDueAt:new Date(Date.now()+(body.severity>=4?24:72)*3600_000)}});
  if(imageIds.length)await tx.complaintImage.updateMany({where:{id:{in:imageIds},ownerId:req.user!.id,complaintId:null},data:{complaintId:c.id}});
  await tx.statusHistory.create({data:{complaintId:c.id,actorId:req.user!.id,status:c.status,note:category.departmentId?"Auto-routed to department":"Awaiting admin routing"}});
  await tx.notification.create({data:{userId:req.user!.id,message:"Complaint "+code+" submitted successfully"}});
  const officers=await tx.user.findMany({where:category.departmentId?{role:"AUTHORITY",departmentId:category.departmentId}:{role:"ADMIN"},select:{id:true}});
  if(officers.length)await tx.notification.createMany({data:officers.map(o=>({userId:o.id,message:"New complaint assigned: "+code}))});
  return c;
 });
 void notifyIssueStakeholders({
  issueId:issue.id,
  eventTitle:"New Complaint Submitted",
  summary:`${req.user!.name} submitted a new complaint (${code}).`,
  note:body.title,
  actorName:req.user!.name
 });
 res.status(201).json({issue});
}));
app.get("/api/me/issues",requireUser,asyncRoute(async(req,res)=>{
 const items=await prisma.complaint.findMany({where:{authorId:req.user!.id},include:complaintInclude,orderBy:{createdAt:"desc"}});
 res.json({items:items.map(publicIssue)});
}));
app.get("/api/me/notifications",requireUser,asyncRoute(async(req,res)=>res.json({items:await prisma.notification.findMany({where:{userId:req.user!.id},orderBy:{createdAt:"desc"},take:50})})));
app.post("/api/me/notifications/read",requireUser,asyncRoute(async(req,res)=>{await prisma.notification.updateMany({where:{userId:req.user!.id,read:false},data:{read:true}});res.json({ok:true});}));
app.post("/api/issues/:id/vote",requireUser,asyncRoute(async(req,res)=>{
 const id=req.params.id;if(!await prisma.complaint.findUnique({where:{id}})){res.status(404).json({error:"Not found"});return;}
 const where={userId_complaintId:{userId:req.user!.id,complaintId:id}};
 const found=await prisma.upvote.findUnique({where});
 if(found)await prisma.upvote.delete({where});else await prisma.upvote.create({data:{userId:req.user!.id,complaintId:id}});
 res.json({supported:!found});
}));
app.post("/api/issues/:id/follow",requireUser,asyncRoute(async(req,res)=>{
 const id=req.params.id;if(!await prisma.complaint.findUnique({where:{id}})){res.status(404).json({error:"Not found"});return;}
 const where={userId_complaintId:{userId:req.user!.id,complaintId:id}};
 const found=await prisma.follow.findUnique({where});
 if(found)await prisma.follow.delete({where});else await prisma.follow.create({data:{userId:req.user!.id,complaintId:id}});
 res.json({following:!found});
}));
app.post("/api/issues/:id/comments",requireUser,asyncRoute(async(req,res)=>{
 const body=z.object({body:z.string().trim().min(2).max(1000)}).parse(req.body);
 const issue=await prisma.complaint.findUnique({where:{id:req.params.id}});if(!issue){res.status(404).json({error:"Not found"});return;}
 if(req.user!.role==="AUTHORITY"&&issue.departmentId!==req.user!.departmentId){res.status(403).json({error:"Outside department"});return;}
 const comment=await prisma.comment.create({data:{complaintId:req.params.id,authorId:req.user!.id,body:body.body}});
 if(req.user!.role==="AUTHORITY"||req.user!.role==="ADMIN")await prisma.notification.create({data:{userId:issue.authorId,message:issue.code+": Official reply posted"}});
 void notifyIssueStakeholders({
  issueId:issue.id,
  eventTitle:req.user!.role==="AUTHORITY"||req.user!.role==="ADMIN"?"Official Response Posted":"New Comment on Complaint",
  summary:`${req.user!.name} posted a comment on ${issue.code}.`,
  note:body.body,
  actorName:req.user!.name
 });
 res.status(201).json({comment});
}));
async function notifyWatchers(tx:Prisma.TransactionClient,issue:{id:string;authorId:string;code:string},message:string) {
 const watchers=await tx.follow.findMany({where:{complaintId:issue.id},select:{userId:true}});
 const ids=[...new Set([issue.authorId,...watchers.map(x=>x.userId)])];
 if(ids.length)await tx.notification.createMany({data:ids.map(userId=>({userId,message:issue.code+": "+message}))});
}
app.get("/api/authority/issues",requireRole("AUTHORITY","ADMIN"),asyncRoute(async(req,res)=>{
 const isAdmin=req.user!.role==="ADMIN";
 const where=isAdmin?{}:{departmentId:req.user!.departmentId??"__none__"};
 const include=isAdmin?{...complaintInclude,images:{select:{id:true,isResolution:true,publicApproved:true}}}:complaintInclude;
 const items=await prisma.complaint.findMany({where,include,orderBy:{createdAt:"desc"},take:500});
 res.json({items:items.map(publicIssue).sort((a,b)=>b.priorityScore-a.priorityScore)});
}));
app.post("/api/issues/:id/status",requireRole("AUTHORITY","ADMIN"),asyncRoute(async(req,res)=>{
 const body=z.object({status:z.nativeEnum(Status),note:z.string().max(2000).default(""),imageId:z.string().optional()}).parse(req.body);
 const issue=await prisma.complaint.findUnique({where:{id:req.params.id}});
 if(!issue){res.status(404).json({error:"Not found"});return;}
 if(req.user!.role==="AUTHORITY"&&(!issue.departmentId||issue.departmentId!==req.user!.departmentId)){res.status(403).json({error:"Outside department"});return;}
 if(!canTransition(issue.status,body.status)||!["UNDER_REVIEW","ASSIGNED","IN_PROGRESS","RESOLVED","REJECTED"].includes(body.status)){res.status(400).json({error:"Invalid status transition"});return;}
 if(body.status==="RESOLVED"&&(!body.imageId||body.note.trim().length<12)){res.status(400).json({error:"Resolution requires photo evidence and a description of at least 12 characters"});return;}
 if(body.imageId){const img=await prisma.complaintImage.findFirst({where:{id:body.imageId,ownerId:req.user!.id,complaintId:null}});if(!img){res.status(400).json({error:"Invalid resolution evidence"});return;}}
 await prisma.$transaction(async tx=>{
  await tx.complaint.update({where:{id:issue.id},data:{status:body.status,resolutionNote:body.status==="RESOLVED"?body.note:undefined,resolvedAt:body.status==="RESOLVED"?new Date():undefined}});
  if(body.imageId)await tx.complaintImage.update({where:{id:body.imageId},data:{complaintId:issue.id,isResolution:true}});
  await tx.statusHistory.create({data:{complaintId:issue.id,actorId:req.user!.id,status:body.status,note:body.note}});
  await notifyWatchers(tx,issue,"Status updated to "+body.status.replaceAll("_"," "));
 });
 void notifyIssueStakeholders({
  issueId:issue.id,
  eventTitle:body.status==="RESOLVED"?"Issue Resolved":`Status Updated: ${body.status.replaceAll("_"," ")}`,
  summary:`${req.user!.name} updated ${issue.code} to ${body.status.replaceAll("_"," ")}.`,
  note:body.note||undefined,
  actorName:req.user!.name
 });
 res.json({ok:true});
}));
app.post("/api/issues/:id/verify",requireUser,asyncRoute(async(req,res)=>{
 const body=z.object({verified:z.boolean(),reason:z.string().trim().max(1000).optional()}).parse(req.body);
 const issue=await prisma.complaint.findUnique({where:{id:req.params.id}});
 if(!issue||issue.authorId!==req.user!.id){res.status(403).json({error:"Only the original reporter can verify resolution"});return;}
 if(issue.status!=="RESOLVED"){res.status(400).json({error:"Issue must be resolved first"});return;}
 if(!body.verified&&(!body.reason||body.reason.length<5)){res.status(400).json({error:"Reason required to reopen"});return;}
 const status=body.verified?"VERIFIED":"REOPENED";
 await prisma.$transaction(async tx=>{
  await tx.complaint.update({where:{id:issue.id},data:{status}});
  await tx.statusHistory.create({data:{complaintId:issue.id,actorId:req.user!.id,status,note:body.reason||"Verified by reporting citizen"}});
  await notifyWatchers(tx,issue,status==="VERIFIED"?"Resolution verified":"Citizen reopened complaint");
 });
 void notifyIssueStakeholders({
  issueId:issue.id,
  eventTitle:body.verified?"Resolution Verified by Citizen":"Complaint Reopened by Citizen",
  summary:`${req.user!.name} ${body.verified?"verified the resolution of":"reopened"} ${issue.code}.`,
  note:body.reason||undefined,
  actorName:req.user!.name
 });
 res.json({ok:true});
}));
app.get("/api/admin/users",requireRole("ADMIN"),asyncRoute(async(_req,res)=>res.json({items:await prisma.user.findMany({select:userSelect,orderBy:{createdAt:"desc"}})})));
app.patch("/api/admin/users/:id",requireRole("ADMIN"),asyncRoute(async(req,res)=>{
 const body=z.object({role:z.enum(["CITIZEN","AUTHORITY","ADMIN"]),departmentId:z.string().nullable().optional(),wardId:z.string().nullable().optional()}).parse(req.body);
 if(req.params.id===req.user!.id&&body.role!=="ADMIN"){res.status(400).json({error:"Cannot remove your own admin access"});return;}
 if(body.role==="AUTHORITY"&&!body.departmentId){res.status(400).json({error:"Authority requires a department"});return;}
 const user=await prisma.user.update({where:{id:req.params.id},data:{role:body.role,departmentId:body.role==="AUTHORITY"?body.departmentId:null,wardId:body.wardId},select:userSelect});
 await prisma.auditLog.create({data:{action:"UPDATE_USER_ROLE",actorId:req.user!.id,entityId:user.id,details:body}});
 res.json({user});
}));
app.post("/api/admin/issues/:id/assign",requireRole("ADMIN"),asyncRoute(async(req,res)=>{
 const body=z.object({departmentId:z.string(),reason:z.string().trim().min(5).max(500)}).parse(req.body);
 if(!await prisma.department.findUnique({where:{id:body.departmentId}})){res.status(400).json({error:"Unknown department"});return;}
 const issue=await prisma.complaint.findUnique({where:{id:req.params.id}});if(!issue){res.status(404).json({error:"Not found"});return;}
 await prisma.$transaction(async tx=>{
  await tx.complaint.update({where:{id:issue.id},data:{departmentId:body.departmentId,status:issue.status==="UNDER_REVIEW"?"ASSIGNED":undefined}});
  await tx.statusHistory.create({data:{complaintId:issue.id,actorId:req.user!.id,status:issue.status==="UNDER_REVIEW"?"ASSIGNED":issue.status,note:"Admin reassignment: "+body.reason}});
  await tx.auditLog.create({data:{actorId:req.user!.id,action:"REASSIGN_COMPLAINT",entityId:issue.id,details:body}});
  await notifyWatchers(tx,issue,"Assigned to a department");
 });
 void notifyIssueStakeholders({
  issueId:issue.id,
  eventTitle:"Complaint Assigned to Department",
  summary:`${req.user!.name} assigned ${issue.code} to a department.`,
  note:body.reason,
  actorName:req.user!.name
 });
 res.json({ok:true});
}));
app.post("/api/admin/images/:id/approve",requireRole("ADMIN"),asyncRoute(async(req,res)=>{
 const body=z.object({approved:z.boolean()}).parse(req.body);
 await prisma.complaintImage.update({where:{id:req.params.id},data:{publicApproved:body.approved}});
 await prisma.auditLog.create({data:{actorId:req.user!.id,action:"IMAGE_PRIVACY_REVIEW",entityId:req.params.id,details:body}});
 res.json({ok:true});
}));
app.patch("/api/admin/departments/:id",requireRole("ADMIN"),asyncRoute(async(req,res)=>{
 const body=z.object({authorityEmail:z.union([z.string().trim().email(),z.literal(""),z.null()]).optional()}).parse(req.body);
 const email=body.authorityEmail?body.authorityEmail.toLowerCase():null;
 const department=await prisma.department.update({where:{id:req.params.id},data:{authorityEmail:email}});
 await prisma.auditLog.create({data:{actorId:req.user!.id,action:"UPDATE_DEPARTMENT_EMAIL",entityId:department.id,details:{authorityEmail:email}}});
 res.json({department});
}));
app.get("/api/analytics",asyncRoute(async(_req,res)=>{
 const [total,verified,resolved,pending,byCategory,byStatus,byDepartment]=await Promise.all([
  prisma.complaint.count(),prisma.complaint.count({where:{status:"VERIFIED"}}),
  prisma.complaint.count({where:{status:{in:["RESOLVED","VERIFIED"]}}}),
  prisma.complaint.count({where:{status:{notIn:["VERIFIED","RESOLVED","REJECTED"]}}}),
  prisma.issueCategory.findMany({select:{name:true,_count:{select:{complaints:true}}}}),
  prisma.complaint.groupBy({by:["status"],_count:{_all:true}}),
  prisma.department.findMany({select:{name:true,_count:{select:{complaints:true}}}})
 ]);
 res.json({total,verified,resolved,pending,resolutionRate:total?Math.round(resolved/total*100):0,byCategory:byCategory.map(c=>({name:c.name,count:c._count.complaints})),byStatus:byStatus.map(s=>({name:s.status,count:s._count._all})),byDepartment:byDepartment.map(d=>({name:d.name,count:d._count.complaints}))});
}));
app.get("/api/open-data.csv",asyncRoute(async(_req,res)=>{
 const all=await prisma.complaint.findMany({select:{code:true,title:true,status:true,city:true,category:{select:{name:true}},department:{select:{name:true}},severity:true,createdAt:true},take:10000});
 const safe=(x:unknown)=>'"'+String(x??"").replace(/^[=+@-]/,"'").replaceAll('"','""')+'"';
 const rows=[["ID","Title","Status","City","Category","Department","Severity","Created At"].map(safe).join(","),...all.map(x=>[x.code,x.title,x.status,x.city,x.category.name,x.department?.name,x.severity,x.createdAt.toISOString()].map(safe).join(","))];
 res.type("text/csv").attachment("civicfix-open-data.csv").send(rows.join("\n"));
}));
app.get("/api/docs.json",(_req,res)=>res.json({openapi:"3.0.3",info:{title:"CivicFix REST API",version:"0.1.0"},paths:{"/api/health":{get:{summary:"Health check",responses:{"200":{description:"OK"}}}},"/api/issues":{get:{summary:"Public complaint list",responses:{"200":{description:"Paginated issues"}}},post:{summary:"Create complaint (requires citizen login)",responses:{"201":{description:"Complaint created"}}}},"/api/analytics":{get:{summary:"Public stats",responses:{"200":{description:"Aggregated stats"}}}}}}));
app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
 if(err instanceof ZodError){res.status(400).json({error:"Validation error",details:err.flatten()});return;}
 if(err instanceof multer.MulterError){res.status(400).json({error:err.message});return;}
 if(err instanceof Prisma.PrismaClientKnownRequestError&&err.code==="P2002"){res.status(409).json({error:"Duplicate record"});return;}
 console.error(err);res.status(500).json({error:"Unexpected server error"});
});
app.listen(env.PORT,()=>console.log("CivicFix API running on http://localhost:"+env.PORT));

