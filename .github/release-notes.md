**Mac:** Apple Silicon (M1 or newer), macOS 14+. Download the `.dmg`. The app is ad-hoc signed, not notarized. On first launch use System Settings → Privacy & Security → Open Anyway, or run `xattr -dr com.apple.quarantine /Applications/LocalClip.app`.

**Windows:** 64-bit, Windows 10 or 11, a CPU with AVX2 (about 2013 or newer). Download the `-setup.exe`. It is not code-signed yet, so SmartScreen may say "Windows protected your PC": choose More info → Run anyway.

Transcription runs on your own machine (Metal GPU on Mac, CPU on Windows). Nothing is uploaded. Verify downloads with `SHA256SUMS.txt` (Mac) and `SHA256SUMS-windows.txt` (Windows).
