import type { LoaderFunction } from "@remix-run/node";
import { getApiForRequest } from "@app/lib/regista-session.server";

/** A profile photo. Each upload gets a new address, so browsers may keep a copy. */
export const loader: LoaderFunction = async ({ request, params }) => {
  const { api } = await getApiForRequest(request);
  const photo = await api.getPhoto(params.photoId ?? "").catch(() => null);
  if (!photo) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });
  return new Response(Buffer.from(photo.image, "base64"), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" },
  });
};
