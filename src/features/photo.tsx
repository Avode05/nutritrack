import { useEffect, useState } from 'react'
import { store } from '../state'

/** Decifra la foto in memoria e la rilascia quando non è più a schermo. */
export function Photo({ id, alt, className = '' }: { id: string; alt: string; className?: string }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let u = '', off = false
    store.getPhoto(id).then((b) => { if (b && !off) { u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); setUrl(u) } }, () => undefined)
    return () => { off = true; if (u) URL.revokeObjectURL(u) }
  }, [id])
  return url ? <img src={url} alt={alt} className={className} /> : <div className={`bg-well ${className}`} />
}
