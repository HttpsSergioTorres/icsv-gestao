import { api } from "@/lib/server/http";
import { readRadioStation } from "@/lib/server/radio";

export function GET() {
  return api(async () => Response.json({ station: await readRadioStation() }));
}
