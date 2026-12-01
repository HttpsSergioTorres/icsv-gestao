import type { Metadata } from "next";
import { Membro } from "@/components/membro";
import "@/components/membro.css";

export const metadata: Metadata = { title: "Área do Membro" };

export default function MemberPage() {
  return <Membro />;
}
