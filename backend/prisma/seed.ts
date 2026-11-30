import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

const departments = [
  ["Road Maintenance", "roads"], ["Solid Waste Management", "waste"],
  ["Water Supply", "water"], ["Electricity & Lighting", "electricity"],
  ["Drainage & Sewerage", "drainage"], ["Parks & Trees", "parks"],
  ["Traffic Engineering", "traffic"], ["Public Works", "public-works"]
] as const;

const categories = [
  ["Potholes", "potholes", "roads"], ["Damaged roads", "damaged-roads", "roads"],
  ["Garbage accumulation", "garbage", "waste"], ["Illegal dumping", "illegal-dumping", "waste"],
  ["Water leakage", "water-leakage", "water"], ["Broken streetlights", "streetlights", "electricity"],
  ["Exposed electrical wiring", "exposed-wiring", "electricity"], ["Blocked drainage", "blocked-drainage", "drainage"],
  ["Sewage overflow", "sewage", "drainage"], ["Damaged footpaths", "footpaths", "public-works"],
  ["Fallen trees", "fallen-trees", "parks"], ["Damaged public property", "public-property", "public-works"],
  ["Traffic infrastructure problems", "traffic", "traffic"], ["Other civic issues", "other", "public-works"]
] as const;

const wards = [
  "Shivajinagar", "Kothrud", "Aundh-Baner", "Hadapsar", "Kondhwa",
  "Dhankawadi", "Warje-Karvenagar", "Yerawada", "Vishrambaug", "Kasba-Vishrambaug"
];

async function run() {
  const adminEmail = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!adminEmail || !adminPassword || adminPassword.length < 20) {
    throw new Error("Set BOOTSTRAP_ADMIN_EMAIL and a BOOTSTRAP_ADMIN_PASSWORD of at least 20 characters.");
  }

  for (const [name, slug] of departments) {
    await db.department.upsert({ where: { slug }, update: { name }, create: { name, slug } });
  }

  const departmentIds = Object.fromEntries((await db.department.findMany()).map(d => [d.slug, d.id]));
  for (const [name, slug, departmentSlug] of categories) {
    const departmentId = departmentIds[departmentSlug];
    await db.issueCategory.upsert({
      where: { slug }, update: { name, departmentId },
      create: { name, slug, departmentId }
    });
  }

  for (const name of wards) {
    await db.ward.upsert({ where: { name }, update: {}, create: { name } });
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);
  await db.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: "CivicFix Administrator",
      email: adminEmail,
      passwordHash,
      role: Role.ADMIN
    }
  });

  console.log("CivicFix seed complete: departments, categories, wards and bootstrap administrator.");
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
}).finally(() => db.$disconnect());
