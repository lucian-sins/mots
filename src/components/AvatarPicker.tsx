import { useRef, useState } from "preact/hooks";
import type { Dict } from "../i18n";

interface Props {
  initial: string;
  fallbackText: string;
  fallbackColor: string;
  labels: Dict["profile"];
}

const SIZE = 128;

/** Crop the picture to a centred square and scale it to 128×128 (WebP, PNG fallback). */
async function toAvatarDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    await image.decode();
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const sx = (image.naturalWidth - side) / 2;
    const sy = (image.naturalHeight - side) / 2;
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no canvas");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, sx, sy, side, side, 0, 0, SIZE, SIZE);
    const webp = canvas.toDataURL("image/webp", 0.85);
    return webp.startsWith("data:image/webp") ? webp : canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function AvatarPicker({ initial, fallbackText, fallbackColor, labels: t }: Props) {
  const [avatar, setAvatar] = useState(initial);
  const [status, setStatus] = useState<"" | "saving" | "saved" | "error">("");
  const [message, setMessage] = useState("");
  const input = useRef<HTMLInputElement>(null);

  async function save(value: string) {
    setStatus("saving");
    setMessage("");
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ avatar: value }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setStatus("error");
        setMessage(data.error ?? t.avatarFailed);
        return;
      }
      setAvatar(value);
      setStatus("saved");
      setMessage(t.avatarSaved);
    } catch {
      setStatus("error");
      setMessage(t.avatarFailed);
    }
  }

  async function onFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      await save(await toAvatarDataUrl(file));
    } catch {
      setStatus("error");
      setMessage(t.avatarRead);
    } finally {
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div class="flex flex-wrap items-center gap-5">
      <div class={`avatar-picker ${status === "saved" ? "is-saved" : ""}`}>
        {avatar ? (
          <img class="avatar" src={avatar} alt="" width={96} height={96} style={{ width: 96, height: 96 }} />
        ) : (
          <span
            class="avatar avatar-initials"
            style={{ width: 96, height: 96, fontSize: 36, background: fallbackColor }}
          >
            {fallbackText}
          </span>
        )}
      </div>
      <div>
        <div class="flex flex-wrap gap-2">
          <label class="btn-primary btn-sm cursor-pointer">
            {status === "saving" ? t.uploading : t.choose}
            <input
              ref={input}
              type="file"
              accept="image/*"
              class="sr-only"
              onChange={onFile}
              disabled={status === "saving"}
            />
          </label>
          {avatar && (
            <button type="button" class="btn-ghost btn-sm" onClick={() => void save("")} disabled={status === "saving"}>
              {t.remove}
            </button>
          )}
        </div>
        <p class="mt-2 text-xs text-ink-soft">{t.avatarHint}</p>
        {message && (
          <p
            class={`mt-2 text-sm ${status === "error" ? "text-terracotta-deep" : "text-sage-deep"}`}
            role={status === "error" ? "alert" : "status"}
          >
            {message}
          </p>
        )}
      </div>
    </div>
  );
}
