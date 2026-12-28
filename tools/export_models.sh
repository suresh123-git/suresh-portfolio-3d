#!/usr/bin/env bash
# Rebuilds every web model from the Blender scripts and compresses it into site/public/models.
#   PY=path/to/python-with-bpy tools/export_models.sh [names...]   (default: all)
# Needs Pillow for python3 (tools/slim_textures.py).
# Names: train block01 kit entrance coforge ailab moonlight stack reviews checkout,
# then akriviacity coforgecity ailabcity moonlightcity (they borrow textures from the others: export them after)
set -euo pipefail
cd "$(dirname "$0")/.."
PY=${PY:-python3}
OUT=${OUT:-renders/glb}
mkdir -p "$OUT"
names=("$@")
[ ${#names[@]} -eq 0 ] && names=(train block01 kit entrance coforge ailab moonlight stack reviews checkout {akrivia,coforge,ailab,moonlight}city)
for n in "${names[@]}"; do
  case $n in
    train)   "$PY" blender/build_block.py -- --part train --glb "$OUT/train.glb" ;;
    block01) "$PY" blender/build_block.py -- --part block --glb "$OUT/block01.glb" ;;
    *city)   "$PY" blender/build_city.py -- --city "${n%city}" --glb "$OUT/$n.glb" ;;
    *)       "$PY" blender/build_district.py -- --district "$n" --glb "$OUT/$n.glb" ;;
  esac
  # --palette false keeps material names: the page shares materials by name and lights them at night
  # everything that stands still and shares a material becomes one mesh (one draw call); the train keeps its cars apart
  join=true; [ "$n" = train ] && join=false
  npx -y @gltf-transform/cli@4 optimize "$OUT/$n.glb" "site/public/models/$n.glb" \
    --compress meshopt --join $join --flatten $join --instance false --palette false --prune-attributes false \
    --texture-compress webp --texture-size "${TEX_SIZE:-512}" > /dev/null
  python3 tools/slim_textures.py "site/public/models/$n.glb"   # small street props: 256 px is plenty
  echo "$n: $(du -k "site/public/models/$n.glb" | cut -f1) KB"
done
