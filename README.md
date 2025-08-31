# Nakato Jane Voice Assistant (Enhanced)

## What’s new
- **No loops**: Auto-listen is **OFF by default**. Jane stops after each reply so you can ask the next question.
- **Stop button**: Immediately cancels listening/speaking and ends the self-test.
- **Echo guard**: Jane won’t re-trigger on her own voice; short cooldown applied after speaking.
- **Voice controls** (Settings → Voice Output):
  - **Speak responses** toggle.
  - **Voice engine**: Browser / Azure / Off.
  - **Choose browser voice** from installed voices.
  - **Azure voice name** (e.g., `en-US-AriaNeural`). Requires Azure key+region.
  - **Upload custom sample** (WAV/MP3). If enabled, that sample plays instead of synthesized TTS. (Note: true voice cloning from a sample requires a server/API and proper consent.)

## General knowledge
- If a question is outside the built‑in interview answers, Jane will **prompt for an OpenAI API key** and then answer using OpenAI.
- Interview questions still work offline.

## Run locally
Serve over HTTPS or `http://localhost` for microphone access:
```bash
python -m http.server 8000
# open http://localhost:8000
```

## Tips
- Click **Start Listening**, speak, then **Stop**.
- Turn **Auto-listen** ON only if you want hands-free follow-ups.
- If the browser voice sounds robotic or switches gender, pick a specific **Browser voice** in Settings, or switch to **Azure** and choose a neural voice.

