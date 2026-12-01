import { readConecta, writeConecta } from "@/lib/server/conecta";
import { api, guardOrigin, json } from "@/lib/server/http";

export function GET() {
  return api(async () => Response.json(await readConecta()));
}

export function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    await writeConecta(await json(request));
    return new Response(null, { status: 204 });
  });
}
