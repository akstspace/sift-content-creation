// Reverse the 15-bit transport in vite.config.ts. Use the RIFF size to omit
// any padding in the last word. Leave colour and alpha decoding to WebP.
export function unpackPicture(words:string) {
  const bytes = new Uint8Array(Math.floor(words.length*15/8))
  let bits=0, value=0, at=0
  for (let i=0;i<words.length;i++) {
    value |= (words.charCodeAt(i)-0x3000) << bits; bits += 15
    while (bits >= 8) { bytes[at++] = value; value >>>= 8; bits -= 8 }
  }
  const view = new DataView(bytes.buffer), length = view.getUint32(4,true)+8
  if (view.getUint32(0)!==0x52494646 || view.getUint32(8)!==0x57454250 || length>at || at-length>1) throw new Error('Corrupt WebP pack')
  return bytes.subarray(0,length)
}
