import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { handleError } from "@/lib/http";
import { VIDEO_MAX_BYTES } from "@/lib/media-limits";
import { currentUser } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as HandleUploadBody;
    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const user = await currentUser();
        if (!pathname.startsWith(`highlights-media/${user.id}/`) || pathname.includes("..")) {
          throw new AppError("Ese archivo no se puede subir.");
        }
        return {
          allowedContentTypes: VIDEO_TYPES,
          maximumSizeInBytes: VIDEO_MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: false,
        };
      },
      onUploadCompleted: async () => undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    return handleError(error);
  }
}
