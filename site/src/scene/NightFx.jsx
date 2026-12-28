import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

// The glow pass: lit windows, lamps and headlights bloom, softly at sunset and fully at night. Loaded
// only once evening comes. It starts from no glow at all, so switching it on doesn't show.
export default function NightFx({ night, on }) {
  const bloom = useRef()
  useFrame(() => {
    const b = bloom.current
    if (!b) return
    b.intensity = 0.5 * night.dusk + 1.1 * night.current
    // sunlit walls are bright at sunset: only what is brighter than them may glow
    b.luminanceMaterial.threshold = 1.15 - 0.3 * night.current
  })
  return (
    <EffectComposer multisampling={4} enabled={on}>
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1.15} luminanceSmoothing={0.2} intensity={0} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
