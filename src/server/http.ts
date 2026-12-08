import { badRequest } from "./errors";

export type IdContext = { params: Promise<{ id: string }> };

export async function idParam(ctx: IdContext): Promise<number> {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) throw badRequest("Invalid id");
  return n;
}

export function searchParams(request: Request): Record<string, string> {
  return Object.fromEntries(new URL(request.url).searchParams);
}
