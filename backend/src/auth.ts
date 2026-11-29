import type { Request,Response,NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "./db.js";
import { env } from "./env.js";
export type AuthUser={id:string; role:"CITIZEN"|"AUTHORITY"|"ADMIN"; departmentId:string|null;wardId:string|null;name:string;email:string};
declare global { namespace Express {interface Request {user?:AuthUser}} }
export const COOKIE="civicfix_session";
export function setSession(res:Response,id:string){const token=jwt.sign({sub:id},env.JWT_SECRET,{expiresIn:"7d"});res.cookie(COOKIE,token,{httpOnly:true,sameSite:"lax",secure:process.env.NODE_ENV==="production",path:"/",maxAge:604800000});}
export async function authenticate(req:Request,_res:Response,next:NextFunction) {
 try {const token=req.cookies?.[COOKIE];if(token){const p=jwt.verify(token,env.JWT_SECRET) as jwt.JwtPayload;const user=await prisma.user.findUnique({where:{id:String(p.sub)},select:{id:true,role:true,departmentId:true,wardId:true,name:true,email:true}});if(user)req.user=user;}}catch{}
 next();
}
export function requireUser(req:Request,res:Response,next:NextFunction){if(!req.user){res.status(401).json({error:"Log in to continue"});return;}next();}
export function requireRole(...roles:AuthUser["role"][]){return (req:Request,res:Response,next:NextFunction)=>{if(!req.user||!roles.includes(req.user.role)){res.status(403).json({error:"Permission denied"});return;}next();};}
