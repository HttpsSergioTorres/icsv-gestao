import { api } from "@/lib/server/http";
import { readMemberHome } from "@/lib/server/member";

export function GET() {
  return api(async () => Response.json(await readMemberHome()));
}
