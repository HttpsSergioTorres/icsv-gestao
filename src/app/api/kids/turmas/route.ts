import { api, guardOrigin, json } from "@/lib/server/http";
import { readKidsTurmas, updateKidsTurmas } from "@/lib/server/kids-turmas";

export async function GET() {
  return api(async () => Response.json(await readKidsTurmas()));
}

export async function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    await updateKidsTurmas(await json(request));
    return new Response(null, { status: 204 });
  });
}
