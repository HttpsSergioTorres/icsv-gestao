import type { Metadata } from "next";
import { MembroCultos } from "@/components/membro-cultos";
import "@/components/membro.css";

export const metadata: Metadata = { title: "Publicações da programação" };

export default function MemberCultosPage() {
  return <MembroCultos />;
}
