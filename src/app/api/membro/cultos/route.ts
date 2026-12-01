import { api, guardOrigin, json } from "@/lib/server/http";
import { readMemberEditions, writeMemberEdition } from "@/lib/server/member";

export function GET(request: Request) {
  return api(async () => Response.json(await readMemberEditions(new URL(request.url).searchParams)));
}

export function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    await writeMemberEdition(await json(request));
    return new Response(null, { status: 204 });
  });
}
