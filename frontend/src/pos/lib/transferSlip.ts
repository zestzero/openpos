import type { TransferSlip } from '@/lib/api'

const MAX_BYTES = 3 * 1024 * 1024
const MAX_PIXELS = 32_000_000

export function transferSlipImage(slip: TransferSlip) {
  return `data:${slip.content_type};base64,${slip.photo}`
}

export async function readTransferSlip(file: File): Promise<TransferSlip> {
  if (!file.size || file.size > MAX_BYTES || (file.type !== 'image/png' && file.type !== 'image/jpeg')) {
    throw new Error('Invalid transfer slip photo')
  }
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Invalid photo'))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
  const image = new Image()
  image.src = data
  await image.decode()
  if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
    throw new Error('Invalid photo dimensions')
  }
  return { photo: data.slice(data.indexOf(',') + 1), content_type: file.type }
}
