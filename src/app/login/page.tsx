import type { Metadata } from "next";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/server/db/seed";
import { AuthForm } from "@/components/auth-form";

export const metadata: Metadata = { title: "Log in" };

type Props = { searchParams: Promise<{ next?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const { next } = await searchParams;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Log in</h1>
      <AuthForm
        mode="login"
        next={next}
        demo={[
          { label: "Customer", email: DEMO_ACCOUNTS.customer },
          { label: "Vendor", email: DEMO_ACCOUNTS.vendor1 },
          { label: "Vendor 2", email: DEMO_ACCOUNTS.vendor2 },
          { label: "Pending vendor", email: DEMO_ACCOUNTS.vendor3 },
          { label: "Admin", email: DEMO_ACCOUNTS.admin },
        ]}
        demoPassword={DEMO_PASSWORD}
      />
    </div>
  );
}
