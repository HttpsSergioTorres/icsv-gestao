import { createFinancePublication, transitionFinancePublication } from "@/lib/server/finance";
import { api, guardOrigin, json } from "@/lib/server/http";

export async function POST(request: Request) {
  return api(async () => {
    guardOrigin(request);
    return Response.json(await createFinancePublication(await json(request)), { status: 201 });
  });
}

export async function PATCH(request: Request) {
  return api(async () => {
    guardOrigin(request);
    await transitionFinancePublication(await json(request));
    return new Response(null, { status: 204 });
  });
}
