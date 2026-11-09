# Notes for the weed service (weed-vlm-service 1.1.0)

Suggestions from wiring CropSage to the service. Nothing here was changed in the service repo; these
are for its owner to decide on. CropSage calls `POST /describe?include=analysis` from its backend only.

## Security

1. **Port 8000 is published on every interface.** `compose.yaml` has `ports: ["8000:8000"]`, so
   anyone on the same network can use a service with no auth, rate limit or TLS. Suggest
   `"127.0.0.1:8000:8000"` as the default, with a comment on how to expose it on purpose. Until then
   CropSage uses its own override: `deploy/weed-service.compose.override.yaml`.
2. **No authentication.** An optional shared key (for example `API_KEY` checked against an
   `Authorization: Bearer` header, off when unset) would make it safe to run behind a plain reverse
   proxy. CropSage already sends `WEEDS_KEY` as a Bearer token for when that exists.
3. **No upload limits beyond 20 MB.** A limit on pixel count (decompression bombs) before decoding
   would protect the CPU profile. CropSage only sends re-encoded JPEGs up to 2048 px, but others may not.

## Contract and answers

4. **The overlay is large.** `overlay_png_base64` is 0.3-1.7 MB of base64 for our photos (up to 3 MB
   per the docs). We keep it in our storage (30 minutes until Save, then with the check), so its size
   is storage and backend bandwidth for every scan, saved or not. Options that would help: a
   `?overlay=jpeg` choice (a photo with tinted masks compresses much better as JPEG), an
   `overlay_max_side` parameter, or `?overlay=none` when the caller does not need it.
5. **Plant check result for `/describe` without `include=analysis`.** `legend` is the only filtered
   list; boxes, stage and impact are only in the unfiltered `analysis`. We match the two by species
   name. A `detections` list inside `/describe` that is already filtered (or a `passed` flag on each
   `analysis.detections[]` entry) would remove that join.
6. **Warnings as codes.** `warnings` are English sentences, so we match them with patterns to show
   them in Arabic. A stable code next to each one (for example
   `{"code": "never_no_weeds", "text": "..."}`) would keep translations working if the wording changes.
   Today any warning we don't recognise is shown in English, marked "not translated yet".
7. **The impact warning is sent even when there are no detections.** It only applies when an impact
   sentence is shown; we hide it ourselves when no weed has one.
8. **`/species` could include display names** (and the stage descriptions), so clients don't copy
   `species_colors.csv` and `describe.py` by hand. We copied the 20 display names and the 60 impact
   sentences into `src/i18n/catalog.ts` and `src/i18n/weedImpact.ts` (for Arabic); a versioned
   endpoint for the impact table would let us detect changes instead of comparing sentences.
9. **Arabic.** If the impact table gains an `impact_sentence_ar` column (agronomist-checked), we would
   use it directly instead of keeping our own table.

## Operations

10. **Timing.** On photos the model had not seen: 22-32 s per photo on the `cpu` profile (12-thread
    i5-12450H), 11-13 s on `gpu` with a GTX 1650 (4 GB). The 4 GB card can't hold everything with
    `-ngl 99 -c 4096` (the model then spills into shared memory and the first photo took ~100 s); we run
    24 layers on the GPU with `-c 2048` through our override, as fast as all layers since the card is busy
    reading the image either way. The first photo after a container start also took ~110 s while CUDA
    compiled kernels; a volume for `CUDA_CACHE_PATH` makes that one-time. Both could go in the service's
    compose file. Note that the 120 s model timeout inside the service is close to that first-photo wait.
11. **One photo at a time.** The service does not say it is busy; queued requests just wait. A
    `/health` field such as `"busy": true` or a queue length would let callers show "busy" instead of
    waiting. CropSage queues its own calls and answers "busy" past 8 waiting photos.
