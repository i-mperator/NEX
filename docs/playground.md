# NEX Playground

Edit a NEX file and run it without an OS image or a local server. The English and Russian interfaces use the same host compiler as [nexc](../nexc).

## Open the page

Choose a successful push on [Verify NEX](https://github.com/i-mperator/NEX/actions/workflows/verify.yml). Download the **nex-playground** artifact while it is available, extract the ZIP, then open `nex-playground.html`. GitHub may require sign-in for artifact downloads.

You can also build the page from this repository with Node.js 22 or 24 and Make.

```sh
make playground
```

Open `build/nex-playground.html` in a current browser with JavaScript, Web Workers and WebAssembly enabled. All compiler sources, examples and standard modules are embedded. The file works offline. CI exercises Chromium.

## Try the examples

| Program | Try this | Expected result |
|---|---|---|
| [Star Garden](../examples/garden.nex) | Tap the screen, press 1 through 8 or focus the screen and press Space. | One of eight flowers grows, lights up or changes color with the sky. |
| [Koi Pond](../examples/koi.nex) | Drag across the pond or press 1 through 8. | Waves cross the pond. Change the light with Space, or use Enter to toggle rain. |
| [Byte counts](../examples/histogram.nex) | Choose HEX or move the slider from `A` to `B`. | The count changes from 3 to 1 in `BANANA`. |
| [Relay](../examples/relay.nex) | Tap a cell to toggle its row and column. Use Enter or **?** for a hint. | Light all 16 cells. Space plays the highlighted cell or advances after a win. |
| [Compass](../examples/compass.nex) | Try `6`, `9` and `3` as direction bits. | A `match` expression returns 45°, 225° and 360 (conflicting directions). |
| [Quarter turn](../examples/main.nex) | Run with `6`, then choose **Export → Project**. | The result is 135°. The ZIP contains `main.nex` and `compass.nex`. |
| [Orbit](../examples/orbit.nex) | Choose bar 9 and press **Music**. | The cursor follows the notes from step 129. Export the 16 bars as an NXM file. |
| [Eclipse](../examples/eclipse.nex) | Change the pixel function and choose Run, then PNG. | The downloaded image is the unscaled 320 × 192 raster. |
| [Square root](../examples/root.nex) | Set Input to `1764` and press Enter. | The result is `42`. Try `1763` for `41`. |

**Run** or **Ctrl/⌘ + Enter** compiles the active draft. Input holds a seed for live programs or comma-separated arguments for a scalar call. Zero-argument functions take an empty input. Raster programs ignore this field. Select a different example and come back to continue a draft. Restoring the original text requires confirmation.

The final function determines the profile. See [runtime profiles](profiles.md) for the signatures of `draw`, `update` and `paint`, `pixel` and `score`. Other entry points must accept and return only `u32`, `i32` or `bool`. Focus a live screen for arrows, Space, Enter, R and keys 1 through 8. Pause stops the clock. Step and explicit input advance a paused program. With reduced motion enabled, live scenes start paused.

## Play back an execution

Select **Quarter turn** and choose **Trace** or press **Ctrl/⌘ + Shift + Enter**. The first step enters `turn`. Advance twice with the slider's Right Arrow key to enter `run` in `compass.nex`. Choose **Caller** to see `bearing = 45` in `main.nex`. **Last** shows the return value `135`.

Select an event in the list or use **First**, **Last** and the arrow buttons. **Source** closes the recording and selects the corresponding token in the editor. Standard `@` modules are viewable in the recording. Only editable sources offer the jump button.

**Trace** starts a separate execution for scalar programs and document filters. For an imported filter, use **Run** first to reveal the document controls. Tracing leaves a previously saved preview intact and never enables downloads for a changed draft. A trap or a step limit opens the last recorded event. See [the trace guide](tracing.md) for limits and data handling.

## Document filters

Select **Byte counts**. The built-in example runs on `BANANA` and selects byte `0x41`. Each of the 256 bars represents one byte value. Click a bar or focus the slider and use the arrow keys to inspect an exact count. The chart reads the same [512-byte table](cli.md#filter-a-document) that the CLI and the [NEXUS workshop](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/OS.md#inspect-a-document) can save.

1. Choose **Uppercase**, **Text statistics**, **Trim line ends** or **Calculator** to try a different program. Edit the sample text and press **Apply**. Text input uses UTF-8. Count bytes rather than characters when checking the 8,192-byte limit.
2. **Load data** reads a file as bytes and displays a read-only hex view. The program waits for **Apply**. Use **Clear** to switch back to text. An empty document is valid.
3. **Save output** downloads the exact result. HEX shows eight bytes per row with a hexadecimal offset. Text is available for valid UTF-8 without unsupported control characters. **Counts · u16** interprets any 512-byte result as 256 little-endian counters.

For your own [filter](profiles.md#filters), open the source and review it. The first **Run** compiles the function and opens an empty input area. A fourth `u32` parameter enables **Argument**. Choose the document and press **Apply** to execute. The filter can copy input bytes into the result, so review the program before giving it sensitive data.

The current tab keeps a separate input for each draft. Editing the input or program invalidates its previous result. Restoring a draft also restores its sample data. Project exports contain source files only. Save the document separately before reloading the page.

## Koi Pond

Choose **Koi Pond** and press **Play** if the preview starts paused. Click or drag on the water. Use the eight numbered buttons to drop water at specific locations, or press **Music** to let each voice disturb one of those points. **Light** switches between blue water and sunset. **Rain** starts or stops the periodic drops. **Reset** returns to the first frame with the current seed. The keyboard equivalents are Space, Enter and R.

To see the simulation one step at a time, pause it and turn rain off. Press **4**, then use **Step** to follow the wave. To change how long ripples last, find `next*31/32` in the source, replace it with `next*27/32` and run the draft. The stronger damping makes the ripples fade sooner. The keyboard commands work in edited versions too.

The [source](../examples/koi.nex) keeps two 41 × 24 grids of signed 16-bit heights and ten control bytes in 3,946 bytes of state. Each update adds the four neighboring heights and twice the center height, divides by three, subtracts the previous height and damps the result. The outside edge stays at zero. The renderer shades 4 × 4 pixel patches by the slope of the water. The fish follow preset paths. Each tail leaves a small wake in the same height field.

To take the source to [NEXUS OS](https://github.com/i-mperator/NEXUS-OS/blob/main/docs/OS.md#koi-pond), select **Export → NEX**. A compatible OS supplies `@shapes.nex`, `@canvas.nex`, `@math.nex` and `@input.nex` from ROM.

## Relay controls

With the screen focused, use the arrows to move the copper outline and Space to play. The crossing cell changes once. The four green bars count the lit cells in each row. Ctrl/⌘ + Z or the left arrow button undoes up to 64 moves. R restarts the board. Keys 1 through 8 select a level. The seed changes the starting arrangement.

Relay requests `wait_input()` after every frame. When you see **Waiting for input**, the scene is ready for another move. The general **Step** control also works when motion is paused.

## Listen to a program

In **Star Garden** press **Music** to play Orbit, North or Rain. The mixer sends the levels of eight voices and the current step to the scene on each frame. The eight keys below the player send number-key events independently. With reduced motion enabled, press **Play** to start the scene clock. Pausing the scene leaves the music running.

In a score, the last function is `score(t:u32)->u32` or `score(t:u32,bpm:u32)->u32`. Run samples it once for each step from 0 to 255. Each row of the chart represents one bit of the result's low byte. Select a bar to seek, or change **BPM** (60–180, default 104) and run again. After a successful run, use **Export → NXM** for NEXUS OS. To render the saved notes as a WAV on the host, run

```sh
./nexc orbit.nxm -o preview.wav
```

Choose **Use in scenes** to keep a copy under **My score**, then **Open Star Garden** and press **Music**. This slot lasts for the current tab. Running new code does not change it until you choose **Use in scenes** again. Edited scenes stay paused until you run them explicitly.

Playback requires Web Audio and a button press. Editing, rerunning or switching drafts stops it. A browser without audio can still display and export a score. The audio graph receives a note table and tempo from the worker. Only the bundled SDK mixer runs in the player.

## Work with several files

Start with **Quarter turn**. It calls a function in **Compass**, which imports `@input.nex`. Change `bearing+90` to `bearing+180` in `main.nex` and run again with input `6` to see `225`.

1. Select **Open** and choose one `.nex.zip` exported by NEX or the NEXUS Home tools. The editor selects the archived entry. You can also choose several `.nex` files together. For a loose selection, the editor selects `main.nex` when present, otherwise the first file. Review the text before pressing **Run**.
2. Switch files in **Program**. Running the selected entry uses the current drafts of its imports. If a diagnostic names another file, **Go to error** opens it at the reported position.
3. Return to the entry, run it and choose **Export → Project**. Check the names shown in the dialog. Only the entry and its local dependencies go into the ZIP. Export any unrelated drafts separately.

Each selection forms a separate group of up to nine files. Imports see that group and the six bundled `@` modules. Opening a single file gives it access only to `@` modules. Follow the [portable filename and size limits](cli.md#pack-a-source-project). The editor normalizes line endings to LF. Keep the exported ZIP intact. The reader accepts only the [NEX archive layout](cli.md#reopen-a-project). For projects from other tools, select the individual sources.

## Files and execution

- Open reads UTF-8 `.nex` files as text. It never starts an imported draft automatically. The limit is 8,192 bytes per file.
- Export saves the current source. WebAssembly and C11 exports require a successful run of that exact draft. The generated code may need profile-specific host functions. Inspect native code and run it only in a trusted environment.
- Drafts live in the current tab. Closing it or reloading the page loses unsaved work. The PNG button captures the last frame at its native resolution.
- Execution takes place in a worker. The UI can cancel a build, and a time limit stops a non-returning call. A timeout can also mean the browser or device was slow. A failed build leaves the previous result marked as stale. Use **Go to error** for diagnostics with a line and column.
- Programs can receive a document selected in the editor. They cannot open paths, connect to a channel partner or control an audio device directly. The browser does not emulate guest scheduling, storage or the native compiler's size limit.

## Verify the UI

Run `make test-host` for the compiler and byte comparisons. The browser suite requires Python and Playwright with its Chromium binary. Run it from a trusted checkout in a virtual environment.

```sh
python3 -m pip install playwright==1.65.2
python3 -m playwright install chromium
make test-playground
```

The suite uses a temporary download directory and writes screenshots under `build/ui/`. CI additionally verifies and loads axe-core. See [the workflow](../.github/workflows/verify.yml) for the exact download and integrity check.
