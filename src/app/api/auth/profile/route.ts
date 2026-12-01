import { z } from "zod";
import { listSessionProfiles, publicUser, selectSessionProfile } from "@/lib/server/auth";
import { api, guardOrigin, json } from "@/lib/server/http";

export function GET() {
  return api(async () => Response.json(await listSessionProfiles()));
}

export function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    const { assignmentId, password, moduleId } = z.strictObject({
      assignmentId: z.uuid(), password: z.string().min(1).max(128).optional(),
      moduleId: z.string().regex(/^[a-z-]{1,32}$/).optional(),
    }).parse(await json(request));
    const { actor, destination } = await selectSessionProfile(assignmentId, password, moduleId);
    return Response.json({ user: publicUser(actor), destination });
  });
}
