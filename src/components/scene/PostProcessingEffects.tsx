import { Bloom, EffectComposer } from '@react-three/postprocessing';

export function PostProcessingEffects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        luminanceThreshold={0.95}
        mipmapBlur
        intensity={0.42}
        radius={0.48}
      />
    </EffectComposer>
  );
}
