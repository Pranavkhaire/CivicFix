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
