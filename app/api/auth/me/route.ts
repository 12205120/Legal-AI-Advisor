import { NextResponse } from "next/server";
import {
  getServerAuthContext,
  hasVerifiedProfessionalPrivilege,
} from "../../../lib/auth/server-auth";

export async function GET() {
  const ctx = await getServerAuthContext();

  if (!ctx.configured) {
    return NextResponse.json({
      configured: false,
      authenticated: false,
      user: null,
      profile: null,
      verifiedProfessional: false,
      message:
        "Supabase environment variables are not set. Running in unconfigured/demo-ready state.",
    });
  }

  if (!ctx.user || !ctx.profile) {
    return NextResponse.json({
      configured: true,
      authenticated: false,
      user: null,
      profile: null,
      verifiedProfessional: false,
    });
  }

  return NextResponse.json({
    configured: true,
    authenticated: true,
    user: { id: ctx.user.id, email: ctx.user.email },
    profile: ctx.profile,
    verifiedProfessional: hasVerifiedProfessionalPrivilege(ctx.profile),
  });
}
