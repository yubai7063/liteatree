// Photos are processed in the browser (ARCHITECTURE §6): orientation applied, EXIF/GPS dropped by redrawing,
// a 512px thumbnail and a 2560px large image, both JPEG (Safari's canvas can't encode WebP).

export const SIZES = { thumb: { edge: 512, quality: 0.82 }, large: { edge: 2560, quality: 0.85 } } as const

/** Target size for a long edge, never upscaling. */
export function fitWithin(width: number, height: number, edge: number) {
  const scale = Math.min(1, edge / Math.max(width, height))
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) }
}

export class ImageError extends Error {}

/** Decodes a file with its EXIF orientation applied (every current browser does this for <img>). */
async function decode(file: File): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    if (!img.naturalWidth) throw new Error('empty')
    return img
  } catch {
    throw new ImageError('decode')
  } finally {
    // Safe: the decoded bitmap stays with the element.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

/** Halves the image until it is within 2× of the target, so the final step stays sharp. */
function draw(source: CanvasImageSource, sw: number, sh: number, width: number, height: number): HTMLCanvasElement {
  let src = source, w = sw, h = sh
  while (w / 2 >= width * 1.5 && h / 2 >= height * 1.5) {
    const half = canvas(Math.round(w / 2), Math.round(h / 2))
    const ctx = half.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, 0, 0, half.width, half.height)
    src = half
    w = half.width
    h = half.height
  }
  const out = canvas(width, height)
  const ctx = out.getContext('2d')!
  // JPEG has no alpha: transparent PNGs get the night background instead of black.
  ctx.fillStyle = '#0c1c28'
  ctx.fillRect(0, 0, width, height)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, 0, 0, width, height)
  return out
}

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c
}

const encodeCanvas = (c: HTMLCanvasElement, mime: 'image/webp' | 'image/jpeg', quality: number) =>
  new Promise<Blob | null>(resolve => c.toBlob(blob => resolve(blob && blob.type === mime ? blob : null), mime, quality))

/** Prefers WebP for smaller downloads; falls back to JPEG on browsers whose canvas cannot encode WebP. */
async function encode(c: HTMLCanvasElement, quality: number): Promise<{ blob: Blob; ext: 'webp' | 'jpg' }> {
  const webp = await encodeCanvas(c, 'image/webp', quality)
  if (webp) return { blob: webp, ext: 'webp' }
  const jpeg = await encodeCanvas(c, 'image/jpeg', quality)
  if (jpeg) return { blob: jpeg, ext: 'jpg' }
  throw new ImageError('encode')
}

export async function processPhoto(file: File): Promise<{ thumb: Blob; large: Blob; ext: 'webp' | 'jpg' }> {
  const img = await decode(file)
  const { naturalWidth: w, naturalHeight: h } = img
  const largeSize = fitWithin(w, h, SIZES.large.edge)
  const largeCanvas = draw(img, w, h, largeSize.width, largeSize.height)
  const large = await encode(largeCanvas, SIZES.large.quality)
  const thumbSize = fitWithin(w, h, SIZES.thumb.edge)
  const thumb = await encode(draw(largeCanvas, largeSize.width, largeSize.height, thumbSize.width, thumbSize.height), SIZES.thumb.quality)
  // Free the big bitmap early on phones.
  largeCanvas.width = largeCanvas.height = 0
  return { thumb: thumb.blob, large: large.blob, ext: large.ext }
}
