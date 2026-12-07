import { api, guardOrigin, json } from "@/lib/server/http";
import { readRadioSettings, writeRadioSettings } from "@/lib/server/radio";

export function GET() {
  return api(async () => Response.json({ settings: await readRadioSettings() }));
}

export function PUT(request: Request) {
  return api(async () => {
    guardOrigin(request);
    return Response.json({ settings: await writeRadioSettings(await json(request)) });
  });
}
