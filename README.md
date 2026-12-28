# ElephantShader v4

Follow a lone elephant along a rainforest trail at first light. Move in close to watch its eyelids blink and the folds of its ears catch the sun, or pull back to see its feet settle on uneven ground.

[![A walking elephant framed by backlit leaves and mist on a forest trail](media/forest-walk.jpg)](media/ElephantShader-v4-Preview.mp4)

**The app renders this scene in real time using WebGL 2.** JavaScript builds and animates the elephant and forest from mathematical functions. GLSL shaders shape the terrain, shade the skin and foliage, and trace light through the mist. The app imports no 3D models, image textures or recorded motion. The screenshots and video are for this README only.

**[Watch the 10-second walk](media/ElephantShader-v4-Preview.mp4)** · 1280 × 720 · 24 fps · silent MP4

The clip starts in **Eye** view, cuts to **Profile** at 2.75 seconds, then moves to **Tracking** at 5.25 seconds. Watch for the trunk lift around 7.5 seconds.

## Highlights

- **One continuous body.** Catmull–Clark subdivision smooths the joints between the torso, legs, head and trunk as the elephant walks.
- **Skin that moves with the face.** Curved creases follow the brow and trunk. Fine cracks break up the highlights. Screen-space contact shadows deepen the folds, and a diffusion pass softens light across the skin.
- **Foot placement on uneven ground.** Each foot samples the same height function that displaces the trail. A planted foot moves with the scrolling terrain to keep it from sliding.
- **Light through mist and leaves.** The volumetric shader traces rays through moving patches of mist and models light passing through thin leaves and ear edges.
- **Five camera views and frame-by-frame export.** Switch between Tracking, Front, Profile, Face and Eye. Save a PNG or render a video at up to 1080p independently of the live resolution.

## Run it locally

Open [index.html](index.html) in a WebGL 2 browser with hardware acceleration. Everything runs offline, with no build step or server required.

![The app in Eye view with the animation paused and the Elephant controls open](media/controls.png)

The app opens in **Eye** at **Fine · 720p**. This three-quarter close-up keeps the near eye, forehead, trunk and folded ears in the same frame. Scroll in for a tighter crop. Choose **Face** for a wider portrait or **Tracking** to see the whole walk. Press Space to pause and switch to **Ultra · 1080p** to inspect the smallest details. Use the time slider to replay a movement.

- Drag to orbit, Shift-drag or right-drag to pan, and scroll to zoom. Double-click the canvas to return to Tracking. Press F for fullscreen.
- **Elephant** adjusts walking pace, trunk swing and lift, ear movement, tusk length and skin relief.
- **Forest** adjusts mist density, sun shafts, terrain height and breeze. With mist at zero there is no suspended medium to illuminate.
- **Light** controls sunlight, subsurface scattering, depth of field, highlight glow, contact shadows and exposure. Contact shadows are active at Fine and Ultra. Lower depth of field to inspect the nearest leaves. Move subsurface scattering to zero to isolate the contribution of transmitted and diffused light.
- Double-click a slider to restore its initial value. **Reset** restores the sliders, resumes playback at time zero and returns to the 720p Eye view.

## Close-up rendering in version 4

![Eye view showing the iris, eyelid folds, ear rims and creases at the base of the trunk](media/eye.jpg)

*Eye view at 720p. The highlights pick out fine cracks near the eyelids and deeper folds across the trunk.*

The new head shape broadens the bridge of the trunk and changes how the brow meets the temples. The upper and lower lids share an opening with the curved eye surface, including during a blink. Tapered ear margins and deeper ridges at the hinges change silhouette as the ears flex.

**Fine** and **Ultra** spend additional GPU time on the following details.

- Local coordinates follow the face and moving trunk. Large curved creases change direction around the eyes, while a second layer of irregular cells and broken lines creates fine surface cracks. Three evaluations of this fine pattern estimate a subpixel surface gradient for shading.
- Cook–Torrance reflection with a GGX distribution gives dry skin, the ear surface and ivory different highlight widths. A broad fill light makes the near eye easier to read in the shadow of the brow.
- Screen-space ambient occlusion estimates contact shadows from the camera depth buffer. The shader reconstructs nearby positions and measures how far they rise above the local tangent plane. Fine uses 16 nearby samples, Ultra uses 24. Set **Light → Contact shadows** to zero to bypass this calculation.
- Out-of-focus glints follow the distant canopy and are weighted by scene brightness, aperture and depth. This is a procedural lens approximation.

For smoother playback on a slower device, choose **Fast · 450p** or **Live · 270p**. You can still export at Fine or Ultra. Higher resolution and the additional shading work increase the load on the GPU.

## Anatomy and motion

![Profile view of the elephant lifting a forefoot above the mossy trail](media/profile.jpg)

*Profile view at 720p. Follow the planted feet against the ground as the body passes over them.*

The torso, limbs, neck, head and trunk share a closed Catmull–Clark subdivision surface. A 3,366-point cage shapes the shoulders, ribs, pelvis, legs, cranial vault, temple hollows and nasal bridge. Folds above the trunk, the central brow groove and fine creases around the eye are mapped in the moving head’s local coordinates.

The eye surface follows the opening between the lids. Separate surfaces form the upper hood, lash line, lower lid and surrounding folds. The shader adds iris fibres, a dark pupil, reflected light and corneal highlights. Each ear flexes independently around its hinge. The sculpted rim thickens along the top and thins toward the irregular lower edge.

Each foot tracks the same procedural trail height as the displaced ground. During stance, the foot moves backward relative to the camera at the speed of the terrain. The trunk carries a local frame along its curved centreline and curls away from rising ground. Trees, ferns and undergrowth recycle over a 42-metre track.

## Light and atmosphere

The renderer creates its own GPU textures for shadow, depth and colour data during each frame.

1. A light-space depth pass captures the elephant’s shadow. The camera pass records colour, depth and material class. The leaf shader adds a central rib, branching veins, worn edges, wet highlights and backlighting.
2. The mist shader marches through a moving 3D density field, stopping at the first visible surface or the distance limit. It integrates single scattering and Beer–Lambert attenuation with a procedural canopy mask and the elephant’s shadow. The volume runs at half the width and height of the scene. Depth-aware filtering reconstructs it at display resolution.
3. The skin pass approximates subsurface scattering with depth- and material-aware screen-space diffusion. Red light spreads farther than green or blue. Ear transmission varies with estimated thickness and veins. Foliage uses a thin-sheet approximation. These are real-time approximations of light transport. The renderer does not trace light paths through a solid model.
4. A depth-dependent lens blur, highlight glow, warm highlights, cooler shadows, filmic tone curve and subtle grain finish the image. A final edge filter smooths high-contrast diagonals.

## Resolution and export

**Fine** starts at 1280 × 720. Export also defaults to 1280 × 720. The canvas scales to the available space. Auto adapts between 320 and 960 pixels wide. You can change export resolution independently of playback.

| Setting | Render size | Subdivision passes | Maximum mist samples per ray |
| --- | --- | ---: | ---: |
| Draft | 320 × 180 | 1 | 10 |
| Live | 480 × 270 | 1 | 10 |
| Live at 160% zoom or higher | 480 × 270 | 2 | 16 |
| Fast | 800 × 450 | 2 | 16 |
| Fine | 1280 × 720 | 2 | 24 |
| Ultra | 1920 × 1080 | 3 | 34 |

**Export** saves the current view as a PNG or renders a silent MP4 or WebM frame by frame. Video encoding depends on browser WebCodecs and available codecs. For slower machines, try 720p at 24 fps. High resolutions can take longer than real time.

## Source and testing

- **figure.js** generates geometry, subdivision stencils, the walk, the terrain and camera transforms.
- **render.js** contains the GLSL and WebGL 2 passes.
- **studio.js**, **index.html** and **studio.css** implement the interface and export workflow.
- **mp4-muxer.js** and **webm-muxer.js** are included with their MIT licenses.

Keep the [media folder](media/) beside this README when copying the documentation. You can omit it when distributing just the app.

Run `node tests/walk.cjs` from the source directory. The test checks indices, material boundaries and closed-surface topology at four geometry levels. It samples 48 seconds of walking on 150% terrain at the lowest level, checking foot drift, pad contact and trunk clearance.

The elephant is a hand-built interpretation of the reference. Anatomy and motion are procedural and have not been validated against a scan or motion capture. Separate surfaces can intersect at extreme angles. Fine vegetation can shimmer at low resolutions, and screen-space effects cannot sample hidden surfaces.

## License

ElephantShader is released under the [MIT License](LICENSE).

`mp4-muxer.js` and `webm-muxer.js` keep the copyright notices in [mp4-muxer-LICENSE.txt](mp4-muxer-LICENSE.txt) and [webm-muxer-LICENSE.txt](webm-muxer-LICENSE.txt).
