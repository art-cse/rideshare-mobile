import { redirect } from "next/navigation";

export default async function Kerkesa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/udhetimi/${encodeURIComponent(id)}/kerko`);
}
