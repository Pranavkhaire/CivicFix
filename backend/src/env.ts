import "dotenv/config";
import { z } from "zod";
export const env=z.object({
 DATABASE_URL:z.string().min(1),
 JWT_SECRET:z.string().min(32),
 FRONTEND_URL:z.string().url().default("http://localhost:3000"),
 PORT:z.coerce.number().default(4000),
 GEMINI_API_KEY:z.string().optional()
}).parse(process.env);
