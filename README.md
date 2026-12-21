# North Tower · 3D geometry study

[Open the viewer](https://mysticalg.github.io/north-tower-geometry/) · [Inspect debris](https://mysticalg.github.io/north-tower-geometry/#view=1) · [Exposed remnants](https://mysticalg.github.io/north-tower-geometry/#view=2)

An interactive visual study of the collapse of World Trade Center 1 on September 11, 2001. The viewer opens paused. The motion estimates are based on matching features in recordings. Hidden geometry, shading and small-scale texture involve modeling choices. This study cannot identify causes, structural members or materials from their appearance.

## Exploring the scene

- **Play from start** follows the full 34.73 seconds in **Overview** from the first motion through the cloud descent and the exposed remnants. It uses the selected speed. Press Home or End to jump to either end of the current study.
- **Overview** shows the estimated cloud, tower, debris and remnants in a common coordinate system. Turn on **Tracked features** to see short paths from the multi-view analysis. Turn off the cloud layers to examine the tracks alone.
- [Antenna tilt](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=6&t=0) follows the two bright sections of the shaft. **Tracked features** adds the path of the upper band.
- [West fragments](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=11&t=252) and [East fragments](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=12&t=227) follow two groups of smaller falling silhouettes. Tap a mesh or use the list to follow a track, such as [M001](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=11&piece=M001&t=252). **All pieces** or Esc returns to the group. The two layers can be switched independently. **Multiview fragments** appear in aqua and **Inferred depth** in ochre in the debris study.
- **Debris** follows six larger estimated pieces. [Both sides](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=10&t=233&context=1) shows the two sides of the falling curtain. [E and F](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=9&t=232&context=1) follows the western tip. Inspect the [low rails](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=3) and [split panel](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=4), or [watch both moving wakes](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=5&context=1). **Cloud and tower** adds context. Hatching shows where the estimated geometry obscures a piece.
- **Remnants** follows the moving edges above the dust. **Inner branches** shows how the side prong and inner upright shift relative to the tall tip. Toggle **Reconstructed frame** to switch between the connected model and the original tracked sections. Turn off **Lower silhouettes** to isolate the mesh.
- [Hanging puffs](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=7&t=252&features=1) follows the bright tuft. **Tracked features** reveals the nearest supported positions of the bright rim and the shorter dark finger.
- [Chimney](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=8&t=420) stays on the upright column past the original 14-second boundary. [Downwind plume](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=9&t=900) holds the wider arc. Play, scrub or step through the full 34.73 seconds from any of these cameras.
- [Descending fork](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=11&t=374) follows a narrow downward curve at the front of the cloud. [Ground front](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=10&t=856) shows the later rolls. Use **Nearby roofs** for scale. Press C to compare these moments with ABC NewsCopter 7. Switch on **Tracked features** for projected landmarks.
- **Free orbit** (O) under the compass keeps the current center, zoom and angle through playback, scrubbing and Play from start in the overview. Drag to rotate, Shift-drag or right-drag to move the pivot, and pinch or scroll to zoom. The model can rotate independently while Compare remains visible. **Follow** realigns with the recording or resumes subject tracking. A new study moment sets a new center. Copy link includes the free camera position.
- **Compare** (C) lines the model up with a selected recording. Move the divider or choose **Side by side**. Drag to pan both views, use the wheel to zoom and press C again to hide the recording. On small screens the source menu is in **Controls**.
- Drag to orbit, scroll to zoom, and hold Shift while dragging to pan. On a touchscreen, pinch to zoom and use two fingers to pan.
- Space plays or pauses. Left and right step by one sample. Add Shift for a one-second step. D opens the debris view. R resets the camera. The link button preserves the time, camera and visible layers.

The common clock has 30 sample positions per second. Quarter-speed playback targets 60 display frames per second by interpolation. Device performance and refresh rate affect playback.

In **Auto**, the drawing resolution can decrease during playback and rises when paused. **Native** locks to display density within browser limits. **2× detail** uses supersampling, subject to the size of the drawing buffer. The readout shows the actual render dimensions. The GPU builds a 312 × 312 × 328 field on supported devices and a smaller field on constrained devices. Playback and frame stepping use the same geometry resolution. Each sample is presented once, with no delayed replacement.

## Reading the evidence

The coordinate system uses the tower faces as axes. Positive X is tower east, positive Y is tower north and Z is height above the concourse in metres. The compass gives the geographic bearing of the observing position. Time is relative to the estimated onset of movement.

Multiple releases can show one camera. A track can follow contrast on a moving cloud, a shadow or a solid object. A single physical feature can generate multiple tracks. Projection error measures agreement between sampled images, with no guarantee of equivalent 3D accuracy.

The antenna track spans 148 samples from 0 to 4.90 s. A regularized curve fits position and shaft direction to the centers, edges and local slopes of two contrasting bands. The initial upper center is set at 505.6 m above the concourse, with 45.5 m between bands. Both dimensions are approximate. The lower band drops out of view earlier, with gaps in coverage before its last three-file reading at 3.80 s. The last part of the fit relies on the upper band and its local slope. The roof inherits this orientation as an approximation. The last, partially visible transition beyond 4.90 s is extrapolated and excluded from the table.

For a consistency check, each of the 14 contributing recordings was removed from the final curve fit in turn while keeping the camera solutions, tracking windows and initial reference offsets fixed. Over 2,609 band observations, the median projected discrepancy in the omitted recordings was 0.60 m at tower scale. The 90th percentile was 2.01 m. Shared camera material, time offsets, viewpoint errors and the assumed dimensions all affect these figures. The table lists file IDs accepted at each sample. It counts the two bands separately, so the same recording can occur in both lists.

### Falling pieces and their trails

The smaller debris layer contains 232 short paths sampled 6,016 times in total between 6.50 and 11.30 seconds. There are 104 M paths with cross-view matches. Of those, 35 have support from at least three recordings. The 128 S paths follow CBS silhouettes and take their unresolved depth and depth velocity from nearby multiview paths. Coverage changes over time. A track can include dust, more than one piece, or a reappearance of an already tracked piece.

The fit uses elongated contrast regions, frame-to-frame association, time overlap, angular agreement and reprojection into the other recordings. It rejects overlaps with larger tracked features. Paths use regularized splines. The close comparisons share a registration adjustment per camera for these tracks. The visible outlines supply estimates of the long axis, taper and apparent shortening. A rigid section follows each fitted pose. Rotation in depth can be ambiguous, particularly in a single view. The reverse side, thickness and edge cuts are approximate. The small fragments have depth-tested surfaces and no hidden outline unless one is selected. Source numbers beside a selected track describe that sample. The full list of views on a path applies to its whole interval.

A is the broad open frame. B is a smaller turning piece. The close view by Bob and Bri helps resolve the openings on A. C is the lower horizontal feature on a second trail. D is the taller split feature above it. Their fitted intervals overlap from 8.67 to 9.00 s. E and F are two silhouettes near the opposite edge. Each is an animated mesh in the cloud's coordinate system. The labels describe their silhouettes. No structural origin or exact identification is established.

| Feature | Coverage | Fitted reference | Main uncertainties |
| --- | --- | --- | --- |
| A | 5.83–9.00 s | Near edge and grid | Far-side openings and broken ends |
| B | 7.63–9.23 s | Center and long axis | Rotation about the long axis |
| C | 6.50–10.43 s | Outer end of the lower rail | Angle and depth of the transverse members, especially when seen edge on |
| D | 8.67–11.40 s | Lower end beside the open notch | Upper contour under the dust, individual vertical members and thickness |
| E | 6.13–8.17 s | Free end of the thin strip | Upper attachment, cross-section and final 0.30 s |
| F | 7.47–9.80 s | Center of the wider lower edge | Depth, hidden returns, material above the edge and final 0.93 s |

For C and D, local contrast filters locate the exposed edge in stabilized images of the fall. A robust multi-view fit with a smooth acceleration penalty estimates the 3D reference path. C has 119 samples with a median of six contributing files and a median per-sample projected RMS of 1.26 m at tower scale. D has 83 samples with a median of five files and a median projected RMS of 1.95 m. Each accepted sample has support from three or more camera groups and at least 19° of angular separation. The counts can include camera directions very close to one another. The figures describe agreement within the fit. True depth errors can be larger.

The orientation of C uses the changing tangent of the lower rail and the apparent separation of the ribs, particularly in NY1 and the aerial view. The fitted orientation of D uses the changing difference between the projected ends and the outer slope. Their spacing in the model is about 7 m. The open notch and stepped outline remain visible as the mesh turns. The model estimates widths, thicknesses, hidden members and reverse faces. The C and D meshes end at their last accepted samples.

For E the image fit follows a narrow dark projection and the angle of its stem. For F it tracks the broader edge after filtering out the strip, then fits its chord and tilt. [Compare with CBS](https://mysticalg.github.io/north-tower-geometry/#view=1&shot=9&t=232&source=35&layout=side&context=1&paths=0&s=92&z=22) or select the BBC Motion Gallery, NY1 or Bob and Bri views. Roof corners, the tower edges and stationary features help remove the pans. The BBC and NY1 views are close in direction and count together when checking angular coverage.

The multi-view portion runs through 7.87 s for E (53 samples, median 11 clips, 2.07 m median projected RMS) and 8.87 s for F (43 samples, median 10 clips, 1.90 m). At least three distinct view groups and 19° of angular coverage are required here. Short continuations use the remaining image positions and a smooth velocity and acceleration estimate. The 9 remaining samples of E and 28 of F carry the label 'continued' in the coordinate table. The record can support a silhouette even when the number and nature of the objects producing it are unclear.

The western edge uses six groups of silhouette profiles every two ticks from 4.60 to 11.67 s. Four groups contribute the outer boundary and the lower edge. Two more limit the far side from Hoboken and Air 11. The model moves and narrows the 3D dust volumes to match those profiles, leaving a cleft at the tip. The two wakes follow earlier positions of E and F. The nearby folds, small-scale texture and geometry hidden behind smoke or roofs are illustrative.

For C and D the [streak table](data/streaks.csv) reports offsets relative to each reference. A bright-to-dark transition was sampled at seven height offsets, from 6 m to 30 m. A local fit estimates horizontal displacement relative to the same tip in each view over a five-sample window. Its residual is horizontal at the chosen level. The transition can include part of the moving panel as well as dust. There are 704 accepted samples for C and 470 for D. The volume follows smoothed offsets, with the upper trail bending toward earlier positions. Thickness, intervening folds and the dust beyond the visible tips are inferred.

### Upper dust and smoke

The bright tuft and adjacent shoulder are fitted separately from the faster downward motion. The fit uses image tracks propagated in both directions from several times, including the group of 39 candidate landmarks at 8.40 s. The matching windows cover 12 recordings (56, 146, 129, 69, 51, 151, 55, 73, 15, 130, 39, 161). The shorter dark finger is fitted from its boundary in at least three of five recordings (146, 69, 56, 36, 55). The [landmark table](data/crown.csv) gives 62 bright-rim samples with gaps between 4.40 and 20.40 s, and 169 dark-edge samples between 6.83 and 12.43 s. The initial bright-rim reference has no independent residual. Discrepancies are computed over the contributing projections at tower scale. The number of files can exceed the number of independent views.

There are 55 moving geometric supports. Their positions follow the tracks, the time-varying motion of nearby features and an estimated continuation where material is obscured. Shapes, growth, joining folds and small-scale appearance are inferred. A feature in turbulent dust can cease to be identifiable long before the dust disappears. Individual landmark labels stop at the last supported match. The colored layers are visual aids.

The chimney uses height-dependent sections fitted to image contours. They incorporate the late edge study in eight recordings (36, 51, 55, 129, 146, 151, 156 and 179). The turning upper profile uses wider shots, including 27, 39, 41, 64 and 123. The upper sky line and the shaded lower edge are estimated separately along a downwind axis. Each fit uses the available angles at a given time and height. Camera perspective and regularization link the sections. The visible surface uses interpolated cross-sections and advected detail. Width, the back side and the far end are less constrained. The fade shows a loss of coverage and does not measure smoke density.

### Lower cloud and remnants

The crest of the descending cloud is estimated from seven views through about 17 seconds. In the cleft, a bright edge moves down and out between two shoulders. A tapered 3D strip follows its fitted tip and a series of ridge sections. The tip fit uses 76 supported samples between 10.83 and 13.37 seconds. The median per-sample weighted RMS discrepancy is 2.29 m on the aligned image planes. The tip is obscured at tick 400. Estimated geometry bridges this gap and extends past the track during the transition. The bright edge alone cannot establish whether any material within it is solid.

The ground layer uses eight moving regions with independent crest heights, forward spread and local billows. The fit starts with manually located neighborhoods. An arc search samples the visible edges at 0.1 s intervals. Regularization across nearby times and camera directions limits jumps when a roof obscures a sector. Local optical flow informs the visual motion of folds. The CSV contains 932 region-time estimates with support in at least two recordings separated by at least seven degrees. Thirteen recordings contribute at different times. The median RMS distance from a fitted position to its contributing arc measurements is 4.99 m in the image planes. The measurements depend on the guided search and the camera estimates. They are not independent accuracy tests. A changing edge can represent different particles at different times.

Visible heights help constrain the upper surface. The path approaching each visible section, hidden spread at street level, extent behind the site and smaller eddies are illustrative. This is a surface reconstruction and does not calculate air pressure, density or flow around individual obstacles. Eleven simplified roof volumes provide visual occlusion and scale using the [2001 Manhattan aerial survey](https://data.cityofnewyork.us/City-Government/2001-Orthoimagery-Manhattan/mx2v-5myb) and selected surviving structures from the later [NYC 3D building model](https://data.cityofnewyork.us/City-Government/3-D-Building-Model/tnru-abg2/about_data). The former 7 WTC roof is approximated separately. The volumes omit much of the skyline and do not reproduce all architectural details or damage in 2001.

### Exposed frame

The [street sightline](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=13&t=785) uses the roof edge of the former 7 WTC and the tall and short tips. The [river skyline](https://mysticalg.github.io/north-tower-geometry/#view=0&shot=12&t=803) uses the spacing and heights of three waterfront roofs and the tall tip. Both are approximate camera matches to supplied stills. The times are representative, since several instants fit the same image.

The moving mesh in [Inner branches](https://mysticalg.github.io/north-tower-geometry/#view=2&shot=5&t=734) is attached to five vertical profiles. Its top sections use the tall shaft, the short upright, a side edge and two additional [tip series](data/spire.csv). The side prong has 212 estimates from 18.07 to 25.10 seconds. The point fits use recordings 129 and 55, with 36 providing another view where available. One sample uses 129 and 36 alone. During the shared clear interval, a separate check in the ABC close view showed a median projected separation of about two metres at tower scale. This includes errors in camera pose, synchronization and choosing the visible end.

The inner upright has 255 estimates from 18.47 to 30.47 seconds, with gaps. Of these, 178 use the regular point fit. For 77 additional samples the ABC West Street view (1) and E.C. Norbro (55) constrain the lateral position, and 55 sets the height. The labels and CSV omit gaps. The mesh interpolates across them and continues into the screened lower region. The lower profile follows changing silhouette support before blending into an inferred wider base. The number of visible edges does not establish the number or identity of structural columns. The broken ends, cross-members, depth and hidden continuation are illustrative.

The last fitted remnant tip is at 32.60 seconds. Five views contribute to a softer silhouette study as the edge fades. The lowest supported band guides the position and spread of an estimated dust transition below it. This broader region may include dust and cannot be identified as a solid object.

The public edition contains viewer code, numerical geometry, source labels and reference links. Source recordings, stills, audio and frame crops are excluded. Open **Sources & method** in the viewer for recording credits and references.

## Comparing recordings

The [comparison view](https://mysticalg.github.io/north-tower-geometry/#view=0&source=146&layout=side) streams one muted recording directly from the [Internet Archive collection](https://archive.org/details/WTC_1_200_Collapse). It contacts the archive when you choose Compare or follow a comparison link. The files remain on the archive's servers. Availability, streaming speed and reuse rights depend on the source.

In Follow mode the two sides share a perspective projection, a time mapping and a pan/zoom center. The recording is shown at the estimated pose for the current sample. Black margins mark the limits of its image. A short close-up can only be compared over its fitted range. The viewer switches to a longer recording outside that range. Camera motion, cuts, changing exposure, occlusion and source-frame duplication can all affect the alignment. Source frames are numbered from zero.

## Files

| File | Contents |
| --- | --- |
| [data/mast.csv](data/mast.csv) | Upper antenna band coordinates, upward unit vector, projected residuals, file IDs and estimated inclination |
| [data/fragments.csv](data/fragments.csv) | Small fragment positions, principal axes in tower coordinates, sizes in metres and supporting recordings. Empty sample views indicate interpolation. |
| data/fragments.json | Poses, profiles and per-tick observation masks for small fragments. The bits follow the order in each track’s ids list. |
| [data/debris.csv](data/debris.csv) | Estimated reference positions, directions, view counts and projection residuals for six fragments and a fit or continuation flag |
| data/debris.json | Time-indexed fragment poses. The reference for A is an edge tip. Its two vectors span the fitted frame. B uses an estimated center and a long axis. C uses an edge, longitudinal axis and transverse axis. D uses a lower end, the span to the second end and the long direction. E and F each use an edge point and two local axes. The rim block holds six sets of changing silhouette constraints in projected metres relative to the moving tip. |
| [data/streaks.csv](data/streaks.csv) | Local horizontal estimates at fixed heights above C and D with contributing file IDs |
| data/scene.json | Estimated cloud height bands, antenna fit, early puff track, file labels and coverage |
| data/motion.deflate | Short feature tracks, zlib-compressed little-endian unsigned 16-bit rows of eight fields. Each row stores segment, tick, XYZ scaled by 60 and offset by 28500, file count, residual × 100 and ray angle × 10. |
| data/profiles.bin and data/ridges.bin | Quantized cross sections and displacement samples |
| [data/crown.csv](data/crown.csv) | Landmark coordinates, file counts and projection discrepancies for the bright rim and dark finger |
| data/crown.bin | 492 time rows from tick 60 to 1042 in steps of two. Each holds 55 groups of four little-endian unsigned 16-bit numbers for XYZ and radius in centimetres. Subtract 25,000 from X and Y before scaling. |
| data/hanging.bin | Suspended plume sections at 522 times from sample 0 to 1042 in steps of two. Each row holds two sets of 109 RGBA8 samples, from 134 to 566 m in steps of 4 m. The first stores center, mean radius and additional edge weight. The second stores second-harmonic support coefficients. |
| data/outflow.bin | 175 rows of 404 RGBA8 samples along the downwind axis, spaced 4 m apart. Each stores upper and lower heights, lateral offset and half-width. The time interval is six ticks with a shorter final interval. |
| [data/fork.csv](data/fork.csv) and [data/fronts.csv](data/fronts.csv) | Supported edge coordinates, angular coverage, recording IDs and discrepancies for the descending tip and ground rolls |
| data/fronts.json and fronts.js | Local ridge sections, eight fitted edge paths, reference roof meshes and interpolated low cloud geometry |
| data/remnants.json and data/profiles.deflate | Estimated vertical sections and sparse silhouette support |
| data/spire.json and data/spire.csv | Five time-varying profiles with 34 height samples each, plus two additional tip series. Positions in the JSON use centimetres with offsets from the previous row after the initial sample. The CSV gives world coordinates in metres and source IDs. |
| data/cameras.json and compare.js | Source filenames, per-sample frame numbers, sensor transforms, camera axes, stream controls and comparison layouts |
| field.js and render.js | Estimated cloud surface, WebGL 2 renderer, depth test and geometry interpolation |
| objects.js, fragments.js and app.js | Debris meshes, study controls and playback |

## Running locally

Serve the repository root over HTTP, for example with `python -m http.server 8000 --bind 127.0.0.1`, then open [the local viewer](http://127.0.0.1:8000/). The site uses native browser APIs and WebGL 2. No package installation or build step is needed.
