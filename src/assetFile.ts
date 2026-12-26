// Files under public/assets. The CrazyGames package carries models and large
// tables gzipped (vite.config.ts `packAssets`), which halves its size; every
// other build serves them as they are.
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'

// Functions: node tests import this module without Vite's env.
const base = () => import.meta.env.BASE_URL + 'assets/'
const packed = () => import.meta.env.PROD && import.meta.env.MODE === 'crazygames'

/** Unpacks gzip data; a host may already have done it through Content-Encoding. */
export async function gunzip(data: ArrayBuffer) {
  const header = new Uint8Array(data, 0, Math.min(2, data.byteLength))
  return header[0] === 0x1f && header[1] === 0x8b
    ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    : data
}
export async function assetData(name: string) {
  const res = await fetch(base() + name + (packed() ? '.gz' : ''))
  if (!res.ok) throw new Error('Asset unavailable: ' + name)
  return packed() ? gunzip(await res.arrayBuffer()) : res.arrayBuffer()
}
export async function loadGlb(name: string): Promise<GLTF> {
  return new GLTFLoader().parseAsync(await assetData(name), base() + name.slice(0, name.lastIndexOf('/') + 1))
}
