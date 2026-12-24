import { Bloom, EffectComposer } from '@react-three/postprocessing';

export function PostProcessingEffects() {
  return (
    <EffectComposer multisampling={0}>
      <Bloom
        luminanceThreshold={1.08}
        mipmapBlur
        intensity={0.18}
        radius={0.38}
      />
    </EffectComposer>
  );
}
