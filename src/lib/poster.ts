/**
 * Arte para redes sociais (Story 9:16 e Post 4:5), desenhada em <canvas> no navegador.
 * Usa a foto de corpo inteiro (ou a de rosto, se não houver).
 */
import { LEVEL_LABEL, STANCE_LABEL, ageFrom, recordOf, type PassportData } from "@/lib/domain";

export const POSTER_FORMATS = {
  story: { width: 1080, height: 1920, label: "Story (9:16)" },
  post: { width: 1080, height: 1350, label: "Post (4:5)" },
} as const;
export type PosterFormat = keyof typeof POSTER_FORMATS;

const BG = "#0b0b0c";
const RED = "#d4161d";
const GOLD = "#e8b931";
const WHITE = "#f4f4f5";
const MUTED = "#a1a1aa";
const FONT = "'Bebas Neue', Impact, 'Arial Narrow', sans-serif";

let fontReady: Promise<void> | null = null;
function loadFont() {
  fontReady ??= (async () => {
    try {
      const face = new FontFace("Bebas Neue", "url(/fonts/bebas-neue.woff2)");
      document.fonts.add(await face.load());
    } catch {
      /* sem a fonte, cai no Impact/Arial Narrow */
    }
  })();
  return fontReady;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Desenha a imagem cobrindo o retângulo (como object-fit: cover), ancorada no topo. */
function drawCover(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = Math.max(0, (img.height - sh) * 0.15); // prioriza a cabeça
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** Maior tamanho de fonte (entre min e max) em que o texto cabe na largura. */
function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number, max: number, min: number) {
  let size = max;
  for (; size > min; size -= 2) {
    ctx.font = `${size}px ${FONT}`;
    if (ctx.measureText(text).width <= maxW) break;
  }
  ctx.font = `${size}px ${FONT}`;
  return size;
}

function text(ctx: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, spacing = 0) {
  ctx.font = `${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.letterSpacing = `${spacing}px`;
  ctx.fillText(t, x, y);
  ctx.letterSpacing = "0px";
}

/** Primeiro + último nome ("João Carlos da Silva" → "JOÃO SILVA"). */
function posterName(full: string) {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 2) return parts.join(" ").toUpperCase();
  return `${parts[0]} ${parts[parts.length - 1]}`.toUpperCase();
}

function stats(d: PassportData) {
  const age = ageFrom(d.birthDate);
  const out: [string, string][] = [];
  if (d.weightKg) out.push(["Peso", `${d.weightKg.replace(".", ",")} kg`]);
  if (d.heightCm) out.push(["Altura", `${(Number(d.heightCm) / 100).toFixed(2).replace(".", ",")} m`]);
  if (d.reachCm) out.push(["Envergadura", `${(Number(d.reachCm) / 100).toFixed(2).replace(".", ",")} m`]);
  if (d.stance) out.push(["Base", STANCE_LABEL[d.stance]]);
  if (age != null && out.length < 4) out.push(["Idade", `${age} anos`]);
  return out.slice(0, 4);
}

export async function drawPoster(d: PassportData, format: PosterFormat): Promise<Blob> {
  await loadFont();
  const { width: W, height: H } = POSTER_FORMATS[format];
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não conseguiu gerar a imagem.");
  ctx.textBaseline = "alphabetic";

  const photo = await loadImage(d.photoBody || d.photoFace);
  const rec = recordOf(d);
  const name = posterName(d.fullName);
  const kicker = `${d.modality} · ${LEVEL_LABEL[d.level]}`.toUpperCase();
  const st = stats(d);

  // fundo
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);

  if (format === "story") {
    // ---------- STORY 1080x1920: foto em cima, texto embaixo ----------
    const photoH = 1340;
    if (photo) drawCover(ctx, photo, 0, 0, W, photoH);
    let g = ctx.createLinearGradient(0, photoH * 0.42, 0, photoH);
    g.addColorStop(0, "rgba(11,11,12,0)");
    g.addColorStop(1, BG);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, photoH);
    g = ctx.createLinearGradient(0, 0, 0, 260);
    g.addColorStop(0, "rgba(11,11,12,.75)");
    g.addColorStop(1, "rgba(11,11,12,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 260);

    // faixa lateral e etiqueta
    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, 18, H);
    const kSize = 46;
    ctx.font = `${kSize}px ${FONT}`;
    ctx.letterSpacing = "4px";
    const kw = ctx.measureText(kicker).width;
    ctx.letterSpacing = "0px";
    ctx.fillStyle = RED;
    ctx.fillRect(70, 80, kw + 44, 70);
    text(ctx, kicker, 92, 133, kSize, WHITE, 4);

    const x = 70;
    const maxW = W - 140;
    // o bloco de texto sobe quando não há apelido/equipe, para ficar sempre ancorado no rodapé
    let y = 1110 + (d.nickname ? 0 : 60) + (d.team ? 0 : 50) + (st.length ? 0 : 140);
    if (d.nickname) {
      const s = fit(ctx, `“${d.nickname.toUpperCase()}”`, maxW, 84, 44);
      text(ctx, `“${d.nickname.toUpperCase()}”`, x, y, s, GOLD, 2);
      y += 20;
    }
    const nSize = fit(ctx, name, maxW, 190, 90);
    y += nSize * 0.86;
    text(ctx, name, x, y, nSize, WHITE);
    if (d.team) {
      y += 70;
      const s = fit(ctx, d.team.toUpperCase(), maxW, 58, 36);
      text(ctx, d.team.toUpperCase(), x, y, s, MUTED, 3);
    }

    // cartel
    y += 60;
    ctx.fillStyle = RED;
    ctx.fillRect(x, y, maxW, 6);
    y += 190;
    const recStr = `${rec.wins}-${rec.losses}-${rec.draws}`;
    text(ctx, recStr, x, y, 200, WHITE);
    ctx.font = `200px ${FONT}`;
    const rw = ctx.measureText(recStr).width;
    text(ctx, "CARTEL", x + rw + 36, y - 98, 50, RED, 4);
    text(ctx, "V · D · E", x + rw + 36, y - 40, 50, MUTED, 4);
    if (d.weightClass) {
      const s = fit(ctx, d.weightClass.toUpperCase(), maxW - rw - 36, 50, 30);
      text(ctx, d.weightClass.toUpperCase(), x + rw + 36, y + 14, s, GOLD, 2);
    }

    // ficha
    if (st.length) {
      y += 70;
      const colW = maxW / st.length;
      st.forEach(([label, value], i) => {
        const cx = x + i * colW;
        if (i > 0) {
          ctx.fillStyle = "#2a2a2e";
          ctx.fillRect(cx - 12, y, 3, 120);
        }
        text(ctx, label.toUpperCase(), cx, y + 42, 38, MUTED, 3);
        const s = fit(ctx, value.toUpperCase(), colW - 28, 66, 36);
        text(ctx, value.toUpperCase(), cx, y + 110, s, WHITE, 1);
      });
    }
  } else {
    // ---------- POST 1080x1350: foto à direita, texto à esquerda ----------
    const px = W - 720;
    if (photo) drawCover(ctx, photo, px, 0, 720, H);
    const g = ctx.createLinearGradient(px, 0, px + 340, 0);
    g.addColorStop(0, BG);
    g.addColorStop(1, "rgba(11,11,12,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 340, H);
    const gb = ctx.createLinearGradient(0, H - 260, 0, H);
    gb.addColorStop(0, "rgba(11,11,12,0)");
    gb.addColorStop(1, "rgba(11,11,12,.85)");
    ctx.fillStyle = gb;
    ctx.fillRect(px, H - 260, 720, 260);

    ctx.fillStyle = RED;
    ctx.fillRect(0, 0, W, 14);

    const x = 64;
    const maxW = 560;
    text(ctx, kicker, x, 120, 44, RED, 4);
    let y = 150;
    if (d.nickname) {
      const s = fit(ctx, `“${d.nickname.toUpperCase()}”`, maxW, 72, 40);
      y += s;
      text(ctx, `“${d.nickname.toUpperCase()}”`, x, y, s, GOLD, 2);
    }
    // nome em duas linhas se precisar
    const words = name.split(" ");
    const lines = words.length > 1 ? [words[0], words.slice(1).join(" ")] : [name];
    const nSize = Math.min(...lines.map((l) => fit(ctx, l, maxW, 170, 70)));
    for (const l of lines) {
      y += nSize * 0.88;
      text(ctx, l, x, y, nSize, WHITE);
    }
    if (d.team) {
      y += 64;
      const s = fit(ctx, d.team.toUpperCase(), maxW, 52, 32);
      text(ctx, d.team.toUpperCase(), x, y, s, MUTED, 3);
    }

    y += 50;
    ctx.fillStyle = RED;
    ctx.fillRect(x, y, 120, 6);
    y += 30;
    text(ctx, "CARTEL", x, y + 44, 46, RED, 4);
    y += 44 + 170;
    text(ctx, `${rec.wins}-${rec.losses}-${rec.draws}`, x, y, 190, WHITE);
    y += 50;
    text(ctx, "VITÓRIAS · DERROTAS · EMPATES", x, y, 36, MUTED, 3);
    if (d.weightClass) {
      y += 60;
      const s = fit(ctx, d.weightClass.toUpperCase(), maxW, 48, 30);
      text(ctx, d.weightClass.toUpperCase(), x, y, s, GOLD, 2);
    }

    // ficha no rodapé, em grade 2x2
    if (st.length) {
      const top = H - (st.length > 2 ? 250 : 130);
      st.forEach(([label, value], i) => {
        const cx = x + (i % 2) * 290;
        const cy = top + Math.floor(i / 2) * 120;
        text(ctx, label.toUpperCase(), cx, cy, 34, MUTED, 3);
        const s = fit(ctx, value.toUpperCase(), 260, 60, 34);
        text(ctx, value.toUpperCase(), cx, cy + 58, s, WHITE, 1);
      });
    }
  }

  // assinatura discreta
  ctx.textAlign = "right";
  text(ctx, "PASSAPORTE DE LUTA", W - 40, H - 36, 30, "rgba(244,244,245,.45)", 4);
  ctx.textAlign = "left";

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Falha ao gerar a imagem."))), "image/png"),
  );
}

export function posterFileName(d: PassportData, format: PosterFormat) {
  const slug = d.fullName
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  return `arte-${format}-${slug || "lutador"}.png`;
}
