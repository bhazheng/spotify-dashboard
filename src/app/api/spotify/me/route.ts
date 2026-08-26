import { NextRequest, NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await auth();
    const token = session?.accessToken || req.headers.get("authorization")?.replace("Bearer ", "");

    if (!token) {
      return NextResponse.json(null, { status: 200 });
    }

    try {
      const data = await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>("/me", token);
      return NextResponse.json(data, {
        status: 200,
        headers: { "Cache-Control": "private, max-age=120" },
      });
    } catch {
      return NextResponse.json(null, { status: 200 });
    }
  } catch (error: any) {
    return NextResponse.json(null, { status: 200 });
  }
}
