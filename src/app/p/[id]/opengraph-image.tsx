import { ImageResponse } from "next/og";
import { getPassport } from "@/lib/passport";
import { LEVEL_LABEL, formatRecord } from "@/lib/domain";

// Imagem que aparece quando o link é colado no WhatsApp/Instagram/Telegram.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Passaporte de Luta";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const p = await getPassport(id);

  const name = p?.athlete.full_name ?? "Passaporte de Luta";
  const nick = p?.athlete.nickname;
  const main = p?.records[0];

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          background: "#0f0f10",
          color: "#f4f4f5",
          borderBottom: "16px solid #d4161d",
        }}
      >
        {p?.photoFaceUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.photoFaceUrl} width={440} height={614} style={{ objectFit: "cover" }} alt="" />
        ) : (
          <div style={{ width: 440, height: 614, background: "#27272a", display: "flex" }} />
        )}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", padding: 56, flex: 1 }}>
          <div style={{ fontSize: 28, color: "#a1a1aa", letterSpacing: 6, textTransform: "uppercase" }}>
            Passaporte de Luta
          </div>
          <div style={{ fontSize: 64, fontWeight: 900, textTransform: "uppercase", lineHeight: 1.05, marginTop: 16 }}>
            {name}
          </div>
          {nick && <div style={{ fontSize: 36, color: "#e8b931", fontStyle: "italic", marginTop: 8 }}>“{nick}”</div>}
          {main && (
            <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
              <div style={{ fontSize: 110, fontWeight: 900 }}>{formatRecord(main)}</div>
              <div style={{ fontSize: 30, color: "#a1a1aa" }}>
                {LEVEL_LABEL[main.level]} · {p?.athlete.team ?? ""}
              </div>
            </div>
          )}
        </div>
      </div>
    ),
    size,
  );
}
