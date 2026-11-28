# Blender headless feasibility (REVISION_02 §1)
- Blender 4.0.2 (Ubuntu archive; blender.org downloads blocked). This build has **no OpenImageDenoise**.
- Representative press frame (2 brushed-steel rolls, sheet, felt, floor, 3 area lights), Cycles CPU, 1920×1080, 64 samples, no denoise: **104.0 s/frame**, still visibly noisy (bench_press.png).
- Full scene complexity (transparency, water, ~5,400 fibre instances, more samples to compensate for no denoiser) → est. ≥5–7 min/frame → 450 frames ≈ 40–50 h; 1800 frames (full film) ≈ days, on 4 CPU cores, no GPU.
- Porting all procedural geometry and frame-driven motion would also be a rewrite of a working baseline.
- Decision: keep and improve the Three.js renderer (≈2 s/frame incl. post FX).
