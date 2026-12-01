import { api, guardOrigin, json } from "@/lib/server/http";
import { limitPublicRequest } from "@/lib/server/rate-limit";
import { registerGuardian } from "@/lib/server/kids";

export async function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    await limitPublicRequest(request, "guardian-signup", 12, 90);
    await registerGuardian(await json(request));
    return new Response(null, { status: 201 });
  });
}
