"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, ApiClientError, fieldErrors } from "@/lib/api";

type Props = {
  mode: "login" | "register";
  next?: string;
  initialRole?: "customer" | "vendor";
  demo?: { label: string; email: string }[];
  demoPassword?: string;
};

const HOME: Record<string, string> = { customer: "/shop", vendor: "/vendor", admin: "/admin" };

export function AuthForm({ mode, next, initialRole = "customer", demo, demoPassword }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: initialRole as string,
    storeName: "",
    phone: "",
    city: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage("");
    try {
      const body =
        mode === "login"
          ? { email: form.email, password: form.password }
          : {
              name: form.name,
              email: form.email,
              password: form.password,
              role: form.role,
              ...(form.role === "vendor"
                ? { storeName: form.storeName, phone: form.phone || undefined, city: form.city || undefined }
                : {}),
            };
      const user = await api<{ role: string }>(`/api/auth/${mode}`, { body });
      // Only follow same-site relative paths after login.
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.push(safeNext ?? HOME[user.role] ?? "/");
      router.refresh();
    } catch (err) {
      setErrors(fieldErrors(err));
      setMessage(
        err instanceof ApiClientError
          ? err.fields.length
            ? "Please fix the fields marked in red."
            : err.message
          : "Something went wrong",
      );
      setBusy(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type = "text", autoComplete?: string) => (
    <div>
      <label className="label" htmlFor={key}>
        {label}
      </label>
      <input id={key} type={type} className="input" value={form[key]} onChange={set(key)} autoComplete={autoComplete} />
      {errors[key] && <p className="mt-1 text-xs text-red-600">{errors[key]}</p>}
    </div>
  );

  return (
    <div className="space-y-4">
      <form className="card space-y-4 p-6" onSubmit={submit} noValidate>
        {mode === "register" && (
          <>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 text-sm font-semibold">
              {(["customer", "vendor"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  className={`rounded-lg py-2 capitalize ${form.role === r ? "bg-white shadow" : "text-slate-500"}`}
                  onClick={() => setForm({ ...form, role: r })}
                >
                  {r === "customer" ? "I want to buy" : "I want to sell"}
                </button>
              ))}
            </div>
            {field("name", "Your name", "text", "name")}
          </>
        )}
        {field("email", "Email", "email", "email")}
        {field("password", "Password", "password", mode === "login" ? "current-password" : "new-password")}
        {mode === "register" && form.role === "vendor" && (
          <>
            {field("storeName", "Store name")}
            {field("phone", "Mobile number (optional)", "tel")}
            {field("city", "City (optional)")}
            <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              New vendor accounts are reviewed by an admin before products can be listed.
            </p>
          </>
        )}
        {message && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{message}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
        </button>
        <p className="text-center text-sm text-slate-600">
          {mode === "login" ? (
            <>
              New here?{" "}
              <Link className="text-brand-700 underline" href="/register">
                Create an account
              </Link>
            </>
          ) : (
            <>
              Already have an account?{" "}
              <Link className="text-brand-700 underline" href="/login">
                Log in
              </Link>
            </>
          )}
        </p>
      </form>

      {demo && demoPassword && (
        <div className="card p-4">
          <p className="text-sm font-semibold">Demo accounts (click to fill)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {demo.map((d) => (
              <button
                key={d.email}
                type="button"
                className="btn-secondary px-3 py-1 text-xs"
                onClick={() => setForm({ ...form, email: d.email, password: demoPassword })}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
