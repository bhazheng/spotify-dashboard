import { NextResponse } from "next/server";
import { auth, spotifyFetch } from "@/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    if (!session?.accessToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const data = await spotifyFetch<SpotifyApi.CurrentUsersProfileResponse>("/me", session.accessToken);
    return NextResponse.json(data, {
      status: 200,
      headers: { "Cache-Control": "private, max-age=120" },
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message || "Failed to fetch user profile" }, { status: 500 });
  }
}
