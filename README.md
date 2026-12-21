# North Tower · 3D geometry study

[Open the viewer](https://mysticalg.github.io/north-tower-geometry/) · [Inspect debris](https://mysticalg.github.io/north-tower-geometry/#view=1) · [Exposed remnants](https://mysticalg.github.io/north-tower-geometry/#view=2)

An interactive visual study of the collapse of World Trade Center 1 on September 11, 2001. The viewer opens paused. The motion estimates are based on matching features in recordings. Hidden geometry, shading and small-scale texture involve modeling choices. This study cannot identify causes, structural members or materials from their appearance.

## Exploring the scene

- **Play from start** follows the full 34.73 seconds in **Overview** from the first motion through the cloud descent and the exposed remnants. It uses the selected speed. Press Home or End to jump to either end of the current study.
- **Overview** shows the estimated cloud, tower, debris and remnants in a common coordinate system. Turn on **Tracked features** to see short paths from the multi-view analysis. Turn off the cloud layers to examine the tracks alone.
- **Debris** follows a broad open frame and a smaller turning object. **Cloud and tower** adds context. Hatching shows where the estimated geometry obscures a piece.
- **Remnants** follows exposed edges after the main descent. Widths are illustrative and missing observations can leave gaps.
- **Compare** (C) lines the model up with a selected recording. Move the divider or choose **Side by side**. Drag to pan both views, use the wheel to zoom and press C again to return to orbit. On small screens the source menu is in **Controls**.
- Drag to orbit, scroll to zoom, and hold Shift while dragging to pan. On a touchscreen, pinch to zoom and use two fingers to pan.
- Space plays or pauses. Left and right step by one sample. Add Shift for a one-second step. D opens the debris view. R resets the camera. The link button preserves the time, camera and visible layers.

The common clock has 30 sample positions per second. Quarter-speed playback targets 60 display frames per second by interpolation. Device performance and refresh rate affect playback.

In **Auto**, the drawing resolution can decrease during playback and rises when paused. **Native** locks to display density within browser limits. **2× detail** uses supersampling, subject to the size of the drawing buffer. The readout shows the actual render dimensions. The GPU builds a 312 × 312 × 328 field on supported devices and a smaller field on constrained devices. Playback and frame stepping use the same geometry resolution. Each sample is presented once, with no delayed replacement.

## Reading the evidence

The coordinate system uses the tower faces as axes. Positive X is tower east, positive Y is tower north and Z is height above the concourse in metres. The compass gives the geographic bearing of the observing position. Time is relative to the estimated onset of movement.

Multiple releases can show one camera. A track can follow contrast on a moving cloud, a shadow or a solid object. A single physical feature can generate multiple tracks. Projection error measures agreement between sampled images, with no guarantee of equivalent 3D accuracy.

The suspended plume uses edge measurements in eight recordings (36, 51, 55, 129, 146, 151, 156 and 179). Each fit uses the available angles at a given time and height. Regularization fills gaps. The crest of the descending cloud is estimated from seven views through about 17 seconds. The near-ground spread behind obstructions is illustrative. The last fitted remnant tip is at 32.60 seconds. Five views contribute to a softer silhouette study as the edge fades. This broader region may include dust and cannot be identified as a solid object.

The public edition contains viewer code, numerical geometry, source labels and reference links. Source recordings, stills, audio and frame crops are excluded. Open **Sources & method** in the viewer for recording credits and references.

## Comparing recordings

The [comparison view](https://mysticalg.github.io/north-tower-geometry/#view=0&source=146&layout=side) streams one muted recording directly from the [Internet Archive collection](https://archive.org/details/WTC_1_200_Collapse). It contacts the archive when you choose Compare or follow a comparison link. The files remain on the archive's servers. Availability, streaming speed and reuse rights depend on the source.

The two sides share a perspective projection, a time mapping and a pan/zoom center. The recording is shown at the estimated pose for the current sample. Black margins mark the limits of its image. A short close-up can only be compared over its fitted range. The viewer switches to a longer recording outside that range. Camera motion, cuts, changing exposure, occlusion and source-frame duplication can all affect the alignment. Source frames are numbered from zero.

## Files

| File | Contents |
| --- | --- |
| [data/debris.csv](data/debris.csv) | Estimated reference positions, directions, view counts and projection residuals for the two fragments |
| data/debris.json | Time-indexed fragment poses. The reference for A is an edge tip. Its two vectors span the fitted frame. B uses an estimated center and a long axis. |
| data/scene.json | Estimated cloud height bands, early puff track, file labels and coverage |
| data/motion.deflate | Short feature tracks, zlib-compressed little-endian unsigned 16-bit rows of eight fields. Each row stores segment, tick, XYZ scaled by 60 and offset by 28500, file count, residual × 100 and ray angle × 10. |
| data/profiles.bin and data/ridges.bin | Quantized cross sections and displacement samples |
| data/hanging.bin | Suspended plume sections at 367 times from sample 310 to 1042 in steps of two. Each time row holds two sets of 83 RGBA8 samples, from 134 to 462 m in steps of 4 m. The first stores center, mean radius and fit weight. The second stores second-harmonic support coefficients. |
| data/remnants.json and data/profiles.deflate | Estimated vertical sections and sparse silhouette support |
| data/cameras.json and compare.js | Source filenames, per-sample frame numbers, sensor transforms, camera axes, stream controls and comparison layouts |
| field.js and render.js | Estimated cloud surface, WebGL 2 renderer, depth test and geometry interpolation |
| objects.js and app.js | Debris meshes, study controls and playback |

## Running locally

Serve the repository root over HTTP, for example with `python -m http.server 8000 --bind 127.0.0.1`, then open [the local viewer](http://127.0.0.1:8000/). The site uses native browser APIs and WebGL 2. No package installation or build step is needed.
