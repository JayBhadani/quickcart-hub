import type { Metadata } from "next";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Sign up" };

type Props = { searchParams: Promise<{ role?: string }> };

export default async function RegisterPage({ searchParams }: Props) {
  const { role } = await searchParams;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Create an account</h1>
      <AuthForm mode="register" initialRole={role === "vendor" ? "vendor" : "customer"} />
    </div>
  );
}
