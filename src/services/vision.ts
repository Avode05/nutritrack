import ortWasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'

/**
 * Modulo sperimentale. Il modello (Apache-2.0, circa 60 MB) si scarica da Hugging Face solo su richiesta,
 * poi resta nella cache del browser. La foto non lascia mai il dispositivo.
 */
const MODEL = 'https://huggingface.co/onnx-community/swin-finetuned-food101-ONNX/resolve/main/onnx/model_q4.onnx'
const CACHE = 'nutritrack-model-v1'
export const MODEL_MB = 60
/** I 101 piatti che il modello conosce, nell'ordine delle sue uscite. */
export const LABELS = 'torta di mele,costine di maiale,baklava,carpaccio di manzo,tartare di manzo,insalata di barbabietole,bignè fritti,bibimbap,budino di pane,burrito,bruschetta,insalata caesar,cannoli,insalata caprese,torta di carote,ceviche,cheesecake,tagliere di formaggi,pollo al curry,quesadilla di pollo,ali di pollo,torta al cioccolato,mousse al cioccolato,churros,zuppa di vongole,club sandwich,tortini di granchio,crème brûlée,croque madame,cupcake,uova ripiene,ciambelle,ravioli orientali,edamame,uova alla Benedict,lumache,falafel,filetto di manzo,fish and chips,foie gras,patatine fritte,zuppa di cipolle,french toast,calamari fritti,riso saltato,frozen yogurt,pane all’aglio,gnocchi,insalata greca,toast al formaggio,salmone alla griglia,guacamole,gyoza,hamburger,zuppa agropiccante,hot dog,huevos rancheros,hummus,gelato,lasagne,bisque di aragosta,panino all’aragosta,maccheroni al formaggio,macaron,zuppa di miso,cozze,nachos,frittata,anelli di cipolla,ostriche,pad thai,paella,pancake,panna cotta,anatra alla pechinese,pho,pizza,braciola di maiale,poutine,costata di manzo,panino con maiale sfilacciato,ramen,ravioli,red velvet,risotto,samosa,sashimi,capesante,insalata di alghe,gamberi e polenta,spaghetti alla bolognese,spaghetti alla carbonara,involtini primavera,bistecca,torta di fragole,sushi,tacos,takoyaki,tiramisù,tartare di tonno,waffle'.split(',')

export const modelReady = async () => typeof caches !== 'undefined' && !!(await (await caches.open(CACHE)).match(MODEL))
export const removeModel = () => caches.delete(CACHE)
export async function downloadModel(onProgress: (ratio: number) => void) {
  const res = await fetch(MODEL, { referrerPolicy: 'no-referrer', credentials: 'omit' })
  if (!res.ok || !res.body) throw new Error('Download del modello non riuscito.')
  const total = Number(res.headers.get('content-length')) || MODEL_MB * 1e6
  let got = 0
  const counted = res.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({ transform(c, ctl) { got += c.length; onProgress(Math.min(1, got / total)); ctl.enqueue(c) } }))
  await (await caches.open(CACHE)).put(MODEL, new Response(counted, { headers: { 'content-type': 'application/octet-stream' } }))
}

/** Pixel RGBA 224×224 → tensore NCHW normalizzato come richiede il modello. */
export function toTensor(px: Uint8ClampedArray, size = 224) {
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], n = size * size
  const out = new Float32Array(3 * n)
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) out[c * n + i] = (px[i * 4 + c] / 255 - mean[c]) / std[c]
  return out
}
export function rank(logits: ArrayLike<number>, top = 5) {
  const xs = Array.from(logits)
  const max = Math.max(...xs)
  const e = xs.map((x) => Math.exp(x - max))
  const s = e.reduce((a, b) => a + b, 0)
  return e.map((v, i) => ({ label: LABELS[i], score: v / s })).sort((a, b) => b.score - a.score).slice(0, top)
}
export async function recognise(file: Blob) {
  const hit = await (await caches.open(CACHE)).match(MODEL)
  if (!hit) throw new Error('Scarica prima il modello.')
  const ort = await import('onnxruntime-web/wasm')
  ort.env.wasm.wasmPaths = { wasm: ortWasm }
  ort.env.wasm.numThreads = 1 // più thread richiederebbero intestazioni che GitHub Pages non consente
  const session = await ort.InferenceSession.create(await hit.arrayBuffer(), { executionProviders: ['wasm'] })
  try {
    const img = await createImageBitmap(file, { resizeWidth: 224, resizeHeight: 224, resizeQuality: 'high' })
    const g = new OffscreenCanvas(224, 224).getContext('2d')!
    g.drawImage(img, 0, 0)
    const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', toTensor(g.getImageData(0, 0, 224, 224).data), [1, 3, 224, 224]) })
    return rank(out[session.outputNames[0]].data as Float32Array)
  } finally { await session.release() }
}
