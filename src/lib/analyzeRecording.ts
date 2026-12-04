async function encodeWav(recording: Blob): Promise<Blob> {
  const context = new AudioContext({ sampleRate: 16000 })
  try {
    const audio = await context.decodeAudioData(await recording.arrayBuffer())
    const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index))
    const dataSize = audio.length * 2
    const buffer = new ArrayBuffer(44 + dataSize)
    const header = new DataView(buffer)
    header.setUint32(0, 0x52494646) // RIFF
    header.setUint32(4, 36 + dataSize, true)
    header.setUint32(8, 0x57415645) // WAVE
    header.setUint32(12, 0x666d7420) // fmt
    header.setUint32(16, 16, true)
    header.setUint16(20, 1, true) // PCM
    header.setUint16(22, 1, true) // Mono
    header.setUint32(24, audio.sampleRate, true)
    header.setUint32(28, audio.sampleRate * 2, true)
    header.setUint16(32, 2, true)
    header.setUint16(34, 16, true)
    header.setUint32(36, 0x64617461) // data
    header.setUint32(40, dataSize, true)

    for (let index = 0; index < audio.length; index++) {
      const sample = channels.reduce((sum, channel) => sum + channel[index], 0) / channels.length
      header.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true)
    }

    return new Blob([buffer], { type: "audio/wav" })
  } finally {
    await context.close()
  }
}

export async function analyzeRecording(recording: Blob) {
  const config = await window.electronAPI.getCurrentLlmConfig()
  const audio = config.provider === "openrouter" ? await encodeWav(recording) : recording
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(audio)
  })
  return window.electronAPI.analyzeAudioFromBase64(dataUrl.split(",")[1], audio.type)
}
