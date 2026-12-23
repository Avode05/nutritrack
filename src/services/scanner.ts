import { BarcodeDetector, prepareZXingModule } from 'barcode-detector/ponyfill'
import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url'

// Di default il modulo arriva da una CDN: qui è incluso nell'app, così funziona offline.
prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? wasmUrl : prefix + path) } })
const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] })

export async function detect(source: ImageBitmapSource): Promise<string | null> {
  const code = (await detector.detect(source))[0]?.rawValue
  return code && /^\d{6,14}$/.test(code) ? code : null
}
export function cameraError(e: unknown) {
  const name = (e as Error)?.name
  if (name === 'NotAllowedError') return 'Permesso per la fotocamera negato. Consentilo dalle impostazioni del sito nel browser, oppure scrivi il codice.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Nessuna fotocamera trovata. Scrivi il codice o scegli una foto.'
  if (name === 'NotReadableError') return 'La fotocamera è occupata da un’altra app.'
  return 'La fotocamera non è disponibile qui: serve un browser recente e una connessione HTTPS.'
}
/** Avvia la fotocamera e chiama `found` alla prima lettura. Restituisce la funzione che spegne tutto. */
export async function startScan(video: HTMLVideoElement, found: (code: string) => void) {
  if (!navigator.mediaDevices) throw new Error('no camera')
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })
  let on = true
  const stop = () => { on = false; stream.getTracks().forEach((t) => t.stop()); video.srcObject = null }
  video.srcObject = stream
  await video.play().catch(() => undefined) // interrotta se la finestra si chiude subito
  const loop = async () => {
    if (!on) return
    if (video.readyState >= 2) {
      const code = await detect(video).catch(() => null)
      if (on && code) { stop(); found(code); return }
    }
    setTimeout(loop, 150)
  }
  void loop()
  return stop
}
