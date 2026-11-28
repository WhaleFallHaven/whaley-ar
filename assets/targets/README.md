The `card-preview-*.png` files are lossless grayscale decodings of the
highest-resolution `trackingData` image in each target of
`whaley-target-bothsides.mind`. They show the actual recognition images rather
than newly illustrated cards. Refresh them if the compiled target file changes.
The page requests them only when its card guide is expanded.

Target indices inside `whaley-target-bothsides.mind`:
- `0`, `1`: classic Whaley card (front / back, 720 × 1028 → 256 × 366 previews)
- `2`, `3`: v4 cube Whaley card (front / back, composited onto white and downscaled to 720 × 720 before baking; UI displays a 256 × 256 transparent preview derived from `whaley-cube-pure.png` as `card-preview-2.png`)

Keep raw high-resolution source PNGs out of git; only commit the compiled `.mind`
binary and the lightweight `card-preview-*.png` previews.
