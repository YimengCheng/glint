# Glint · Glitter Camera

[Open the camera](https://yimengcheng.github.io/glint/) · [中文版体验](https://yimengcheng.github.io/glint/zh.html) · [中文说明](./README.zh-CN.md)

Blow gently into your phone to send glitter across a photo. Pause the flight, focus on a single fleck, and tilt the finished card to watch the light move.

<img src="./preview.jpg" width="340" alt="A Glint photo card with a lilac Y2K frame and stardust foil">

## Try it in 30 seconds

1. Tap the opening animation to bring the glitter back. Start with a sample or choose **Photo / Video**.
2. Tap **Use mic** and give a short puff. For a silent demo, press **Hold to blow**.
3. Pause and drag the timeline. In **Focus**, adjust the focus distance, depth of field and iridescence. Tap the shutter to keep that frame.
4. Choose **Make a 3D card**. Combine five frames with five foils. Drag, move your pointer or tilt a supported phone to catch the light. Tap the card to flip it.

**Try a clip, too.** Hold the shutter for up to five seconds or import a short video. Choose **Make a lenticular card** and turn it from side to side to scrub through the frames.

## Behind the interaction

- **Placement** works with any subject. Touch places glitter at a point, Edge lifts it from below, and Gravity lets it collect along the frame.
- **Focus** changes how the suspended particles catch the light. Scrubbing keeps the same flight so you can adjust the lens without blowing again.
- **Style codes** carry the glitter mix, lens settings, frame and foil. Both languages read the same code. The QR on the back contains no photo.

The web edition of this Xiaohongshu project processes your media locally. Mic and motion access are optional. Sharing and recording depend on browser support. A motion card exports as a short video, with MP4 or WebM depending on your browser.

## Run locally

Run `python3 -m http.server 8765 --bind 127.0.0.1` from this directory and open [English](http://127.0.0.1:8765/) or [简体中文](http://127.0.0.1:8765/zh.html). No build or API key is needed.

Created by [Yimeng Cheng](https://github.com/YimengCheng) with AI-assisted prototyping. The bundled QR libraries, qrcode-generator and jsQR, retain their license notices in [qr.js](./qr.js).

## Copyright and permissions

© 2026 Yimeng Cheng (辛苦了P图大师). All rights reserved in the original code, artwork, interface graphics, text and other material in this project to the extent owned by the author.

You’re welcome to try Glint, share the demo link and share the photos and cards you create with it using media you have the right to use. Publishing this repository does not grant an open-source licence. Please obtain the author's written permission before copying, adapting, redistributing or commercially reusing protected project material, unless permitted by law, GitHub’s terms or a separate licence.

Third-party materials remain subject to their own terms. [qr.js](./qr.js) includes qrcode-generator under the MIT License and jsQR under the Apache License 2.0. Their notices and licence texts are preserved in that file.
