import { createWorker } from 'tesseract.js'

export async function runOcrFromDataUrl(imageDataUrl: string): Promise<string> {
  const worker = await createWorker('eng+kor')
  try {
    const result = await worker.recognize(imageDataUrl)
    return result.data.text.trim()
  } finally {
    await worker.terminate()
  }
}
