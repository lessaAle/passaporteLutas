/**
 * Prepara fotos no próprio navegador antes de ir para o PDF:
 *  - corrige a rotação de fotos de celular (EXIF);
 *  - recorta no centro na proporção padrão (todos os passaportes ficam iguais);
 *  - reduz o tamanho e converte para JPEG (formato aceito pelo gerador de PDF).
 */
export const PHOTO_FORMATS = {
  face: { width: 600, height: 750, label: "Foto de rosto" }, // 4:5
  body: { width: 800, height: 1200, label: "Foto de corpo inteiro" }, // 2:3 (usada também na arte)
} as const;

export type PhotoKind = keyof typeof PHOTO_FORMATS;

export async function preparePhoto(file: File, kind: PhotoKind): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Envie um arquivo de imagem.");
  if (file.size > 25 * 1024 * 1024) throw new Error("Imagem muito grande (máx. 25 MB).");

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // HEIC (iPhone) só abre no Safari; nos outros navegadores pedimos JPG/PNG
    throw new Error("Não consegui abrir essa imagem. Tente uma foto em JPG ou PNG.");
  }

  const { width: W, height: H } = PHOTO_FORMATS[kind];
  const target = W / H;
  const source = bitmap.width / bitmap.height;

  let sw = bitmap.width;
  let sh = bitmap.height;
  if (source > target) sw = Math.round(bitmap.height * target);
  else sh = Math.round(bitmap.width / target);
  const sx = Math.round((bitmap.width - sw) / 2);
  // no rosto, puxa o recorte para cima (a cabeça costuma ficar no terço superior)
  const sy = kind === "face" ? Math.round((bitmap.height - sh) * 0.3) : Math.round((bitmap.height - sh) / 2);

  const scale = Math.min(1, W / sw);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(sw * scale);
  canvas.height = Math.round(sh * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Seu navegador não conseguiu processar a imagem.");
  ctx.fillStyle = "#fff"; // PNG com transparência vira fundo branco
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  return canvas.toDataURL("image/jpeg", 0.85);
}
