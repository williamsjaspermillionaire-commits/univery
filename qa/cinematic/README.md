# Rendering review

These images use the same local synthetic environment with external requests blocked. Chromium SwiftShader rendered the actual Three.js scene. The detailed run explicitly opted into environment reflections and shadows on desktop. The production default keeps software devices on direct lighting. Mobile selected direct lighting. Hardware GPU performance was not measured.

| Before | After |
| --- | --- |
| ![Desktop before](before-desktop.jpg) | ![Desktop after](after-desktop.jpg) |

[Mobile](after-mobile.jpg) retains the full aircraft framing.

Run the existing synthetic Vite server described in qa/RELEASE-QA.md, then execute `QA_DETAILED_SOFTWARE=1 python qa/cinematic_rendering.py`. Set `QA_BASE` to target another local test server and `QA_RENDER_OUTPUT` for image output. The harness blocks external API requests and makes no account or payment changes.

The rendering check verified a successful drawn frame, the selected lighting tier, shadows on desktop, reverse scrolling, context-loss fallback, keyboard skip and reduced motion. CPU tests separately verify deterministic geometry, release and landing, quality thresholds and GPU resource disposal.
