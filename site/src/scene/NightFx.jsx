import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, N8AO, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'

// The finishing pass, on every device but slow ones: soft contact shadows where surfaces meet (ambient
// occlusion, half resolution), a restrained glow round lamps and screens after dark, and the film-like tone
// curve. The page starts with it in place, so nothing changes on screen when it arrives.
export default function NightFx({ night, on, overview }) {
  const bloom = useRef()
  useFrame(() => {
    const b = bloom.current
    if (!b) return
    b.intensity = 0.25 * night.dusk + 0.5 * night.current
    // sunlit walls are bright at sunset: only what is brighter than them may glow
    b.luminanceMaterial.threshold = 1.3 - 0.2 * night.current
  })
  return (
    <EffectComposer multisampling={4} enabled={on}>
      <N8AO halfRes aoRadius={overview ? 6 : 2.4} distanceFalloff={1} intensity={2.6} quality="medium" color="#0b0d14" />
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1.3} luminanceSmoothing={0.25} intensity={0} radius={0.55} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  )
}
