// avatar.ts – A profile picture from the window: an emoji, a photo (JPEG or PNG) or a drawing (checked SVG).
// Anything else becomes the default picture.
import { safeSvg } from "../../domain/svg.ts";
import { DEFAULT_AVATAR } from "../../../shared/views/avatars.ts";

export function checkAvatar(a: unknown): string {
  if (typeof a !== "string") return DEFAULT_AVATAR;
  if (a.length <= 16 && !a.startsWith("data:")) return a;
  if (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(a) && a.length < 400_000) return a;
  if (a.startsWith("data:image/svg+xml")) {
    const svg = safeSvg(decodeURIComponent(a.replace(/^data:image\/svg\+xml(;charset=utf-8)?,/, "")));
    if (svg) return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }
  return DEFAULT_AVATAR;
}
