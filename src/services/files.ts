export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
/** Riduce la foto e la riscrive in JPEG: occupa meno e perde i metadati, posizione GPS compresa. */
export async function shrink(file: Blob, max = 1280): Promise<ArrayBuffer> {
  const img = await createImageBitmap(file)
  const r = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * r)
  c.height = Math.round(img.height * r)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  img.close()
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.82))
  if (!blob) throw new Error('Immagine non leggibile.')
  return blob.arrayBuffer()
}
