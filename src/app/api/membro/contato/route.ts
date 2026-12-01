import { api, guardOrigin, json } from "@/lib/server/http";
import { updateMemberContact } from "@/lib/server/member";

export function PATCH(request: Request) {
  return api(async () => {
    guardOrigin(request);
    return Response.json(await updateMemberContact(await json(request)));
  });
}
