// Giữ đúng màu giao diện trên màn hình vẽ trong cảnh 3D (30/11, người làm đồ án chê màn điện thoại nhịp 0 "mờ"):
// cả khung hình đi qua tone mapping ACES ở cuối chuỗi hậu kỳ, nên trắng thẻ #fdfdfc ra xám khoảng 80% và mọi màu
// giao diện bị nén tương phản. Vật liệu màn áp sẵn phép nghịch đảo của đúng hàm ACES đó (three
// `ACESFilmicToneMapping`, phơi sáng 1), để sau hậu kỳ màu ra đúng token. Cần bộ đệm HDR (EffectComposer mặc định
// dùng nửa số thực): trắng sau nghịch đảo vào khoảng 12.
// Kèm một độ lệch mip âm khi lấy mẫu texture màn, cho chữ nhỏ trên màn nét hơn khi máy nhìn xa.
import type { Material } from "three";

const INVERSE_ACES = /* glsl */ `
vec3 uehInverseAces( vec3 c ) {
  const mat3 ACESInputMat = mat3(
    vec3( 0.59719, 0.07600, 0.02840 ),
    vec3( 0.35458, 0.90834, 0.13383 ),
    vec3( 0.04823, 0.01566, 0.83777 )
  );
  const mat3 ACESOutputMat = mat3(
    vec3(  1.60475, -0.10208, -0.00327 ),
    vec3( -0.53108,  1.10813, -0.07276 ),
    vec3( -0.07367, -0.00605,  1.07602 )
  );
  // Nghịch đảo ma trận ra, rồi giải phương trình bậc hai của RRTAndODTFit theo từng kênh.
  vec3 y = clamp( inverse( ACESOutputMat ) * clamp( c, 0.0, 1.0 ), 0.0, 0.985 );
  vec3 A = 1.0 - 0.983729 * y;
  vec3 B = 0.0245786 - 0.4329510 * y;
  vec3 C = -( 0.000090537 + 0.238081 * y );
  vec3 v = ( -B + sqrt( max( B * B - 4.0 * A * C, 0.0 ) ) ) / ( 2.0 * A );
  return max( inverse( ACESInputMat ) * v, 0.0 ) * 0.6;
}
`;

/** Áp phép nghịch đảo ACES và độ lệch mip cho một vật liệu màn hình (MeshBasicMaterial có `map`). */
export function keepUiColors<M extends Material>(material: M, mipBias = -0.6): M {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${INVERSE_ACES}`)
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        #ifdef USE_MAP
          diffuseColor *= texture2D( map, vMapUv, ${mipBias.toFixed(2)} );
        #endif`,
      )
      .replace(
        "#include <tonemapping_fragment>",
        "gl_FragColor.rgb = uehInverseAces( gl_FragColor.rgb );",
      );
  };
  material.customProgramCacheKey = () => `ueh-ui-${mipBias}`;
  return material;
}
