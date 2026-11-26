"use client";
import { signIn, signOut } from "next-auth/react";
export default function Hyrja({ brenda, callbackUrl = "/panel" }: { brenda: boolean; callbackUrl?: string }) {
  return brenda
    ? <button onClick={() => signOut({ callbackUrl: "/panel" })}>Dil</button>
    : <button onClick={() => signIn("github", { callbackUrl })}>Hyr me GitHub</button>;
}
