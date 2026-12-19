import { planting } from './planting'

self.onmessage = ({data}: MessageEvent<Parameters<typeof planting>>) => {
  self.postMessage(planting(...data))
}
