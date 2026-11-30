import "dotenv/config";
import { PrismaClient, Role, Status } from "@prisma/client";
import bcrypt from "bcryptjs";
const db=new PrismaClient();
const departments=[
 ["Road Maintenance","roads"],["Solid Waste Management","waste"],["Water Supply","water"],
 ["Electricity & Lighting","electricity"],["Drainage & Sewerage","drainage"],
 ["Parks & Trees","parks"],["Traffic Engineering","traffic"],["Public Works","public-works"]
];
const defs=[
 ["Potholes","potholes","roads"],["Damaged roads","damaged-roads","roads"],
 ["Garbage accumulation","garbage","waste"],["Illegal dumping","illegal-dumping","waste"],
 ["Water leakage","water-leakage","water"],["Broken streetlights","streetlights","electricity"],
 ["Exposed electrical wiring","exposed-wiring","electricity"],["Blocked drainage","blocked-drainage","drainage"],
 ["Sewage overflow","sewage","drainage"],["Damaged footpaths","footpaths","public-works"],
 ["Fallen trees","fallen-trees","parks"],["Damaged public property","public-property","public-works"],
 ["Traffic infrastructure problems","traffic","traffic"],["Other civic issues","other","public-works"]
] as const;
const wards=["Shivajinagar","Kothrud","Aundh-Baner","Hadapsar","Kondhwa","Dhankawadi","Warje-Karvenagar","Yerawada","Vishrambaug","Kasba-Vishrambaug"];
const spots:[[number,number,string],...[number,number,string][]]=[
 [18.5308,73.8475,"Shivajinagar"],[18.5074,73.8077,"Kothrud"],[18.559,73.789,"Aundh-Baner"],
 [18.5089,73.9259,"Hadapsar"],[18.477,73.891,"Kondhwa"],[18.461,73.851,"Dhankawadi"],
 [18.488,73.803,"Warje-Karvenagar"],[18.551,73.887,"Yerawada"],
 [18.516,73.857,"Vishrambaug"],[18.52,73.86,"Kasba-Vishrambaug"]
];
async function run(){
 for(const [name,slug] of departments)await db.department.upsert({where:{slug},update:{name},create:{name,slug}});
 const dept=Object.fromEntries((await db.department.findMany()).map(x=>[x.slug,x.id]));
 for(const [name,slug,d] of defs)await db.issueCategory.upsert({where:{slug},update:{name,departmentId:d?dept[d]:null},create:{name,slug,departmentId:d?dept[d]:null}});
 for(const name of wards)await db.ward.upsert({where:{name},update:{},create:{name}});
 const cats=await db.issueCategory.findMany();
 const wardRows=await db.ward.findMany();
 const hash=await bcrypt.hash("DemoPass123!",12);
 const demoUsers=[
  {name:"Demo Citizen",email:"citizen@civicfix.demo",role:"CITIZEN" as Role,departmentId:null},
  {name:"Demo Officer",email:"authority@civicfix.demo",role:"AUTHORITY" as Role,departmentId:dept.roads},
  {name:"Demo Administrator",email:"admin@civicfix.demo",role:"ADMIN" as Role,departmentId:null}
 ];
 for(const u of demoUsers)await db.user.upsert({where:{email:u.email},update:{},create:{...u,passwordHash:hash}});
 const citizen=await db.user.findUniqueOrThrow({where:{email:"citizen@civicfix.demo"}});
 if(await db.complaint.count()===0){
  const statuses:Status[]=["SUBMITTED","UNDER_REVIEW","ASSIGNED","IN_PROGRESS","RESOLVED","VERIFIED","REOPENED"];
  for(let i=0;i<120;i++){
   const category=cats[i%cats.length];
   const [lat,lng,area]=spots[i%spots.length];
   const status=statuses[i%statuses.length];
   const createdAt=new Date(Date.now()-(i%150)*86400000);
   const issue=await db.complaint.create({data:{
    code:"CF-DEMO-"+String(i+1).padStart(4,"0"),title:category.name+" near "+area,
    description:"Synthetic demonstration complaint illustrating "+category.name.toLowerCase()+" in "+area+". This is not a real municipal report.",
    categoryId:category.id,departmentId:category.departmentId,wardId:wardRows.find(w=>w.name===area)?.id,
    authorId:citizen.id,severity:1+(i%5),safetyRisk:i%13===0,status,
    latitude:lat+Math.sin(i*13)*.013,longitude:lng+Math.cos(i*7)*.013,address:area+", Pune",
    createdAt,slaDueAt:new Date(createdAt.getTime()+72*3600000),
    resolvedAt:status==="RESOLVED"||status==="VERIFIED"?new Date(createdAt.getTime()+48*3600000):null,
    resolutionNote:status==="RESOLVED"||status==="VERIFIED"?"Demonstration resolution evidence only; no real repair claimed.":null
   }});
   await db.statusHistory.create({data:{complaintId:issue.id,actorId:citizen.id,status:"SUBMITTED",note:"Synthetic demonstration record",createdAt}});
   if(status!=="SUBMITTED")await db.statusHistory.create({data:{complaintId:issue.id,actorId:citizen.id,status,note:"Sample state for presentation"}});
  }
 }
 console.log("Seed complete: 120 synthetic Pune complaints and three demo accounts.");
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>db.$disconnect());
