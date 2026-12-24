import { Bloom, EffectComposer } from '@react-three/postprocessing';

export function PostProcessingEffects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        luminanceThreshold={0.75}
        mipmapBlur
        intensity={1.1}
        radius={0.62}
      />
    </EffectComposer>
  );
}
