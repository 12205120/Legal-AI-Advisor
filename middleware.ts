import { type NextRequest } from "next/server";
import { updateSupabaseSession } from "./app/lib/supabase/middleware";

export async function middleware(request: NextRequest) {
  return await updateSupabaseSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|vrm|wasm)$).*)",
  ],
};
