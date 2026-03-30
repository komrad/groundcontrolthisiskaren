# Voice AI Platform Comparison for "Ground Control, This Is Karen"

**Research Date:** March 29, 2026
**Use Case:** Realtime conversational voice AI for a browser-based game featuring a passive-aggressive Karen character. Sessions ~5 minutes. Needs low latency, strong character adherence, custom whiny/nasally voice, browser/WebSocket compatibility.

---

## Summary Comparison Table

| Platform | Est. Cost / 5-min Session | Latency (voice-to-voice) | Voice Customization | Character Adherence | Browser Support | Turn-Taking / VAD |
|---|---|---|---|---|---|---|
| **OpenAI Realtime API (gpt-realtime-mini)** | ~$0.15–$0.35 | ~300–500ms | 10 preset voices + custom (limited access) | Very Good (GPT-class) | WebSocket + WebRTC | Excellent (semantic VAD) |
| **OpenAI Realtime API (gpt-realtime-1.5)** | ~$0.50–$1.00 | ~300–500ms | 10 preset voices + custom (limited access) | Excellent (best quality) | WebSocket + WebRTC | Excellent (semantic VAD) |
| **ElevenLabs Conversational AI** | ~$0.40–$0.50 | ~300–500ms (Flash v2.5 TTS: ~75ms) | Excellent: voice cloning + voice design from text prompts | Good (BYO LLM) | WebSocket + WebRTC | Good (client-side VAD) |
| **Vapi.ai** | ~$0.35–$1.25 | ~500–800ms | Via provider (ElevenLabs, PlayHT, etc.) | Good (BYO LLM) | WebSocket | Good (interrupt detection) |
| **LiveKit + LLM** | ~$0.05–$0.15 (self-hosted) | ~400–800ms | Via any TTS provider | Depends on LLM choice | WebRTC (native) | Excellent (semantic turn detector, 85% TP / 97% TN) |
| **Deepgram Voice Agent API** | ~$0.25–$0.38 | ~200–400ms (Aura-2 TTFB: ~90ms) | Aura-2 voices (limited character range) | Depends on LLM choice | WebSocket | Good (built-in) |
| **Google Gemini Live API** | ~$0.02–$0.12 (paid) / FREE | ~300ms target | Native Gemini voices (limited) | Good (Gemini-class) | WebSocket (full-duplex) | Good (native barge-in) |
| **Hume AI (EVI 3)** | ~$0.20–$0.30 | ~300ms | Octave TTS: text-prompt voice design | Excellent (emotion-aware + system prompt) | WebSocket | Excellent (emotion-aware) |
| **Retell AI** | ~$0.35–$0.60 | ~600ms | Via ElevenLabs, PlayHT, Cartesia, OpenAI | Good (BYO LLM option) | WebSocket + Web SDK | Good |
| **Play.ai** | ~$0.55–$0.90 | ~400–700ms | Voice cloning + presets | Good | WebSocket (wss://api.play.ai) | Good |
| **Claude + STT/TTS Pipeline** | ~$0.08–$0.20 | ~600–1200ms (pipeline overhead) | Via any TTS provider | Excellent (Claude excels at roleplay) | Custom build required | Depends on STT choice |

---

## 1. OpenAI Realtime API (Currently Used)

### Models Available
- **gpt-realtime-1.5** — Flagship voice model ("best voice model for audio in, audio out")
- **gpt-realtime-mini** — Cost-optimized variant

### Pricing (per 1M tokens)

| | gpt-realtime-1.5 | gpt-realtime-mini |
|---|---|---|
| Audio Input | $32.00 | $10.00 |
| Audio Output | $64.00 | $20.00 |
| Audio Cached Input | $0.40 | $0.30 |
| Text Input | $4.00 | $0.60 |
| Text Output | $16.00 | $2.40 |

### Estimated Cost per 5-min Session
- **gpt-realtime-mini:** ~$0.15–$0.35 (assuming ~2.5 min user speech, ~2.5 min AI speech, plus system prompt tokens)
- **gpt-realtime-1.5:** ~$0.50–$1.00 per session

### Latency
- WebRTC STUN RTT: ~60–70ms baseline
- Voice-to-voice roundtrip: ~300–500ms typical
- Semantic VAD can add ~100–200ms but improves turn-taking quality

### Turn-Taking / VAD
- **Server VAD:** Configurable `silence_duration_ms` (default 500ms)
- **Semantic VAD:** Transformer-based model that predicts whether user is done speaking based on semantic completeness, not just silence. Handles "uhhm" and trailing speech well.
- Known issue: combining `noise_reduction` with `semantic_vad` can cause latency spikes

### Voice Options
- 10 built-in voices: alloy, ash, ballad, coral, echo, sage, shimmer, verse, **marin**, **cedar** (marin/cedar recommended for best quality, exclusive to Realtime API)
- **Custom voices:** Available to eligible customers (contact sales). Up to 20 custom voices per org. Provide a short audio sample for the model to replicate.
- **Karen voice feasibility:** Would need custom voice access OR pick closest preset (shimmer has a lighter quality). Custom voice cloning could achieve whiny/nasally with the right reference audio.

### Character Adherence
- Very good system prompt adherence (GPT-4o class reasoning)
- 32K context window, 4K max output tokens
- Strong at maintaining character personas across conversation

### Browser Support
- WebSocket API and WebRTC both supported
- Well-documented JavaScript SDK

### Limitations
- Custom voices require sales approval
- No fine-tuning available for realtime models
- Audio cached input pricing is great but requires careful session management
- System prompt re-sent each turn (text token cost adds up)

---

## 2. ElevenLabs Conversational AI

### Pricing
- **Voice-only calls:** Starting at $0.10/min (standard), $0.08/min (annual Business plan)
- 95% discount on silence periods >10 seconds
- LLM costs currently absorbed by ElevenLabs (will eventually be passed on)
- No cost to create agents; testing calls billed at half rate

### Estimated Cost per 5-min Session
- ~$0.40–$0.50 (at $0.08–$0.10/min)

### Latency
- Flash v2.5 TTS: ~75ms time-to-first-byte
- End-to-end with LLM: ~300–500ms typical
- WebRTC option for lowest latency

### Turn-Taking / VAD
- Client-side VAD with intelligent interruption handling
- Decent but not as sophisticated as OpenAI's semantic VAD

### Voice Customization — BEST IN CLASS
- **Instant Voice Cloning:** Clone any voice from a few seconds of audio
- **Professional Voice Cloning:** Higher quality, more samples needed
- **Voice Design:** Generate entirely new voices from text descriptions (e.g., "A whiny, nasally middle-aged woman who sounds perpetually annoyed")
- **Karen voice feasibility:** EXCELLENT. Voice Design can target exact vocal qualities. Could describe "passive-aggressive, whiny, nasally suburban mom" and iterate.

### Character Adherence
- Depends on the LLM you choose (BYO LLM or their hosted options)
- Agent configuration includes system prompts and behavior tuning
- Less direct control over reasoning quality compared to OpenAI native

### Browser Support
- WebSocket API and WebRTC both supported
- npm SDK available (`@11labs/client`)
- Works natively in all modern browsers

### Limitations
- LLM costs will eventually be added on top (currently free — timing unclear)
- Character adherence depends on which LLM you route through
- Less tightly integrated than OpenAI's speech-to-speech (uses pipeline architecture)

---

## 3. Vapi.ai

### Pricing
- **Orchestration fee:** $0.05/min base
- **Total cost:** $0.07–$0.25+/min depending on model choices
- Additional costs: STT provider, LLM, TTS, telephony (each billed separately)

### Estimated Cost per 5-min Session
- ~$0.35–$1.25 depending on stack choices

### Latency
- ~500–800ms typical (depends on pipeline components)
- Optimizes pipeline orchestration

### Turn-Taking / VAD
- Interrupt detection (callers can speak while agent talks)
- Backchanneling (short acknowledgments like "mhm", "yeah")
- Emotion and intent cue detection

### Voice Customization
- Uses third-party voices: ElevenLabs, PlayHT, Deepgram, etc.
- Whatever the chosen TTS provider supports
- **Karen voice feasibility:** Good if using ElevenLabs voices through Vapi

### Character Adherence
- BYO LLM — depends on model choice
- Good system prompt support
- Squads feature for multi-agent workflows

### Browser Support
- WebSocket-based
- Developer-first platform with detailed API control

### Limitations
- Costs add up quickly with multiple providers
- More complex setup than all-in-one solutions
- Developer-heavy; not ideal for quick prototyping
- Primarily telephony-focused (phone calls), web calls are secondary

---

## 4. LiveKit + LLM (Open Source Framework)

### Pricing
- **Managed service:** $0.01/min agent session + WebRTC minutes ($0.0004–$0.0005/min)
- **Self-hosted:** FREE (open source) — only pay for your LLM/STT/TTS providers
- Free tier: 1,000 agent session minutes/month
- Ship plan: $50/mo, Scale: $500/mo

### Estimated Cost per 5-min Session
- **Managed:** ~$0.05 (LiveKit) + LLM/STT/TTS costs
- **Self-hosted:** Only LLM/STT/TTS costs (could be $0.05–$0.15 with cheap providers)

### Latency
- Framework adds minimal overhead (~10–50ms for VAD)
- End-to-end depends on chosen STT/LLM/TTS pipeline
- Typical: ~400–800ms voice-to-voice

### Turn-Taking / VAD — BEST IN CLASS (open source)
- **Semantic turn detector:** Open-weights transformer model
- 85% true positive rate (correctly identifies user still speaking)
- 97% true negative rate (correctly identifies user finished)
- ~50ms model inference, runs on CPU, <500MB RAM
- Configurable `end_of_turn_delay`

### Voice Customization
- Plug in ANY TTS provider (ElevenLabs, PlayHT, Cartesia, Deepgram Aura, etc.)
- **Karen voice feasibility:** Excellent flexibility — use whatever TTS gives you the best Karen voice

### Character Adherence
- Plug in ANY LLM (Claude, GPT, Gemini, open-source)
- **Could use Claude for best roleplay adherence** with ElevenLabs for voice
- Full control over prompting and conversation flow

### Browser Support
- WebRTC native (LiveKit IS a WebRTC platform)
- Excellent browser SDKs
- Agent Builder for no-code prototyping

### Limitations
- Requires more engineering effort than managed solutions
- Pipeline architecture adds latency vs speech-to-speech models
- Self-hosting requires infrastructure management
- Semantic turn detector: 85% TP means 15% false negatives (may cut off user occasionally)

---

## 5. Deepgram Voice Agent API (Build Your Own)

### Pricing

| Component | Cost |
|---|---|
| STT (Nova-3 streaming) | $0.0077/min |
| TTS (Aura-2) | $0.030/1K chars |
| Voice Agent API (Standard) | $0.075/min |
| Voice Agent API (BYO LLM+TTS) | $0.050/min |
| + Your LLM costs | varies |

### Estimated Cost per 5-min Session
- **Full stack:** ~$0.38 ($0.075/min x 5)
- **BYO LLM+TTS:** ~$0.25 ($0.050/min x 5) + LLM costs
- **DIY pipeline (STT only):** ~$0.04 STT + LLM + TTS costs

### Latency — FASTEST STT
- Aura-2 TTS TTFB: ~90–200ms (sub-200ms)
- Nova-3 STT: industry-leading speed
- End-to-end: ~200–400ms achievable

### Turn-Taking / VAD
- Built-in VAD in Voice Agent API
- Less sophisticated than LiveKit's semantic detection

### Voice Customization
- Aura-2: Multiple preset voices, decent quality
- Limited character voice range compared to ElevenLabs
- **Karen voice feasibility:** Moderate. Aura voices are clear but somewhat generic. BYO TTS option lets you use ElevenLabs instead.

### Character Adherence
- Depends on LLM choice
- Voice Agent API supports BYO LLM

### Browser Support
- WebSocket API for all products
- Well-documented, production-ready

### Limitations
- Aura-2 voices lack the character range needed for a distinctive Karen
- BYO approach requires more integration work
- Pipeline latency still higher than native speech-to-speech

---

## 6. Google Gemini Live API

### Pricing — CHEAPEST OPTION

| Component | Gemini 3.1 Flash Live (per 1M tokens) |
|---|---|
| Audio Input | $3.00 ($0.005/min) |
| Audio Output | $12.00 ($0.018/min) |
| Text Input | $0.75 |
| Text Output | $4.50 |
| **Free Tier** | **Yes — all usage free** |

### Estimated Cost per 5-min Session
- **Free tier:** $0.00
- **Paid tier:** ~$0.02–$0.12 (extremely cheap)
- **IMPORTANT:** Billing is per-turn with cumulative context — tokens from past turns are re-billed each turn, so costs increase through conversation

### Latency
- Full-duplex WebSocket connection
- Target: sub-300ms
- Real-world reports of 5–6 second latency in some cases (earlier versions)
- Gemini 3.1 Flash Live (March 2026) is significantly improved

### Turn-Taking / VAD
- Native barge-in support (user can interrupt)
- Improved pitch and pace recognition in 3.1 Flash Live
- Still maturing compared to OpenAI's semantic VAD

### Voice Customization
- Native Gemini voices only (limited selection)
- No voice cloning or custom voice design
- **Karen voice feasibility:** POOR. Limited voice options, no way to create a whiny/nasally character voice.

### Character Adherence
- Gemini-class reasoning (good but not GPT-4o or Claude level for roleplay)
- System instructions supported
- Can follow a train of thought for 2x longer than previous versions

### Browser Support
- WebSocket API (full-duplex)
- Available through Google AI Studio and Vertex AI

### Limitations
- Very limited voice customization (deal-breaker for Karen character)
- Per-turn cumulative billing can be surprising for longer conversations
- Still in preview (gemini-3.1-flash-live-preview)
- Roleplay adherence is weaker than OpenAI or Claude
- Free tier may have rate limits

---

## 7. Hume AI (EVI 3)

### Pricing

| Plan | Monthly | EVI 3 Minutes Included | Overage/min |
|---|---|---|---|
| Free | $0 | 5 min | N/A |
| Starter | $3 | 40 min | N/A |
| Pro | $70 | 1,200 min | $0.06 |
| Scale | $200 | 5,000 min | $0.05 |
| Business | $500 | 12,500 min | $0.04 |

### Estimated Cost per 5-min Session
- **Pro plan (at scale):** ~$0.25–$0.30
- **Scale plan:** ~$0.20–$0.25
- **Business plan:** ~$0.20

### Latency
- EVI 3: sub-300ms response time
- Ultra-low latency claims

### Turn-Taking / VAD — EMOTION-AWARE
- Detects emotional state from voice (worried, excited, frustrated)
- Adjusts response tone and timing based on detected emotion
- Excellent for character interactions

### Voice Customization — EXCELLENT FOR CHARACTERS
- **Octave TTS:** Text-prompt based voice design
- Natural language voice descriptions: tone, personality, emotion, context
- Example: "A fast-talking sports announcer with a booming, energetic voice"
- **Karen voice feasibility:** EXCELLENT. Octave can design voices from descriptions like "A whiny, nasally, passive-aggressive suburban woman in her 40s who speaks with barely contained irritation"
- Voice prompt + system prompt together shape the character holistically

### Character Adherence — EXCELLENT
- System prompt shapes both language AND speaking style
- Emotion-aware responses create more believable character interactions
- EVI 3 personality mimicry is advanced
- The emotion detection could enhance Karen's passive-aggression (detecting player frustration and responding accordingly)

### Browser Support
- WebSocket API
- JavaScript SDK available

### Limitations
- Smaller company, less battle-tested at scale than OpenAI
- Free tier is only 5 minutes (barely one session)
- Pricing requires a plan commitment for reasonable rates
- Less extensive documentation than OpenAI or ElevenLabs

---

## 8. Retell AI

### Pricing
- Base: $0.07+/min (pay-as-you-go, no platform fee)
- LLM costs: varies ($0.003/min for GPT-5 Nano to $0.08/min for Claude 4.5 Sonnet)
- Premium voices: $0.040/min (ElevenLabs) vs $0.015/min (standard)
- Concurrency: 20 free, then $8/concurrent call/month

### Estimated Cost per 5-min Session
- ~$0.35–$0.60 depending on LLM and voice choices

### Latency
- ~600ms (industry-competitive)
- Optimized full pipeline

### Turn-Taking / VAD
- Good but not differentiated

### Voice Customization
- Voices from ElevenLabs, PlayHT, Cartesia, MiniMax, OpenAI
- 50+ languages
- **Karen voice feasibility:** Good if using ElevenLabs voices

### Character Adherence
- BYO LLM via WebSocket, or use hosted models
- No-code builder for agent configuration

### Browser Support
- WebSocket + Web SDK
- Web call setup guide available

### Limitations
- Primarily designed for phone call automation (sales, support)
- Audio WebSocket API is deprecated in favor of newer SDKs
- Gaming/entertainment is not their core use case
- SOC 2 / HIPAA compliance adds overhead you don't need

---

## 9. Play.ai (PlayHT)

### Pricing

| Plan | Monthly | Minutes Included | Overage/min |
|---|---|---|---|
| Free | $0 | 30 | N/A |
| Starter | $9 | 50 | $0.18 |
| Creator | $49 | 300 | $0.16 |
| Pro | $99 | 700 | $0.14 |
| Scale | $299 | 2,500 | $0.11 |

### Estimated Cost per 5-min Session
- **Creator plan (efficient use):** ~$0.55–$0.90 (blended rate)
- High overage rates compared to competitors

### Latency
- ~400–700ms typical

### Turn-Taking / VAD
- Basic turn-taking support

### Voice Customization
- Voice cloning available
- Multiple preset voices
- **Karen voice feasibility:** Moderate-to-Good with cloning

### Character Adherence
- No-code voice agent builder
- System prompt support

### Browser Support
- WebSocket API: `wss://api.play.ai/v1/talk/`
- Send base64 encoded audio, receive audio responses

### Limitations
- Expensive compared to alternatives
- Less sophisticated turn-taking
- Smaller ecosystem and community
- Less documentation than major platforms

---

## 10. Anthropic Claude + STT/TTS Pipeline

### Pricing (Build Your Own)

| Component | Cost |
|---|---|
| Deepgram Nova-3 STT | $0.0077/min |
| Claude 3.5 Haiku (fast) | ~$0.01–$0.03/response |
| Claude 4.5 Sonnet (quality) | ~$0.05–$0.10/response |
| ElevenLabs TTS | ~$0.02–$0.04/response |
| OR Deepgram Aura-2 TTS | ~$0.01/response |

### Estimated Cost per 5-min Session
- **Budget (Haiku + Deepgram Aura):** ~$0.08–$0.15
- **Quality (Sonnet + ElevenLabs):** ~$0.15–$0.25

### Latency — MAIN WEAKNESS
- Pipeline overhead: STT (~100ms) + LLM (~300–800ms) + TTS (~100–200ms)
- Total: ~600–1200ms voice-to-voice
- No native speech-to-speech optimization

### Turn-Taking / VAD
- Must implement yourself or use a framework (LiveKit)
- Deepgram has decent built-in VAD for STT
- No semantic turn detection unless you add LiveKit

### Voice Customization
- Whatever TTS provider you choose
- ElevenLabs for best character voice options
- **Karen voice feasibility:** Excellent (with ElevenLabs)

### Character Adherence — BEST FOR ROLEPLAY
- Claude is widely regarded as the best LLM for maintaining character personas
- Excels at nuanced dialogue, emotional cues, and distinctive character voices in text
- Claude Opus 4.6 specifically noted for "maintaining complex character personas across long conversations"
- Extended thinking could enhance character consistency (but adds latency)

### Browser Support
- Must build custom WebSocket bridge
- Or use LiveKit framework for browser integration

### Limitations
- **Pipeline latency is the killer** — 600–1200ms breaks conversational flow
- No native speech-to-speech (always goes through text)
- Significant engineering effort to build and maintain
- VAD/turn-taking must be solved separately
- Claude has no audio understanding (can't detect tone/emotion from voice)

---

## Recommendation Matrix

### Best Overall for This Project: **OpenAI Realtime API (gpt-realtime-mini)**
- Good balance of cost, latency, turn-taking, and character adherence
- Already integrated (no migration cost)
- Semantic VAD is excellent for natural conversation
- **Weakness:** Limited voice customization without custom voice access

### Best Voice Customization: **ElevenLabs Conversational AI** or **Hume AI**
- ElevenLabs Voice Design can create a Karen voice from a text description
- Hume AI's Octave TTS offers similar text-to-voice-design plus emotion awareness
- Both excellent for creating a distinctive whiny/nasally Karen character

### Best Value: **Google Gemini Live API**
- Free tier available, paid tier is pennies per session
- **BUT** voice customization is too limited for a Karen character

### Best for Character Roleplay Quality: **Claude + STT/TTS** or **Hume AI EVI 3**
- Claude is the best LLM for staying in character
- Hume's emotion awareness adds another dimension to character interactions
- **BUT** Claude pipeline has latency issues

### Best DIY/Flexible: **LiveKit + Claude + ElevenLabs**
- Open source framework, best semantic turn detection
- Use Claude for unmatched roleplay quality
- Use ElevenLabs for the perfect Karen voice
- **BUT** highest engineering effort and pipeline latency

### Most Cost-Efficient at Scale: **Gemini Live** (if voice doesn't matter) or **LiveKit self-hosted + cheap LLM**

---

## Recommended Approach for Karen Game

### Option A: Stay with OpenAI Realtime (Lowest Risk)
- Keep current `gpt-realtime-mini` setup
- Apply for custom voice access to get a Karen-like voice
- Cost: ~$0.15–$0.35 per 5-min session
- Pros: Already working, excellent turn-taking, good character adherence
- Cons: Voice customization requires sales approval

### Option B: OpenAI Realtime + ElevenLabs Voice (Best Karen Voice)
- Use OpenAI Realtime for the LLM/conversation intelligence
- Route TTS through ElevenLabs for the custom Karen voice
- This may require a pipeline approach, adding latency
- Cost: ~$0.25–$0.50 per session

### Option C: Hume AI EVI 3 (Best Character Experience)
- Native emotion-aware voice AI
- Octave TTS for custom Karen voice design
- Emotion detection enhances the passive-aggressive dynamic
- Cost: ~$0.20–$0.30 per session (at Scale plan)
- Risk: Smaller platform, less proven at scale

### Option D: LiveKit + Claude + ElevenLabs (Best Quality, Most Effort)
- Best roleplay adherence (Claude) + best voice (ElevenLabs) + best turn detection (LiveKit)
- Self-hosted for cost control
- Cost: ~$0.10–$0.20 per session
- Risk: Significant engineering effort, pipeline latency ~600–1000ms

---

## Sources

- [OpenAI API Pricing](https://developers.openai.com/api/docs/pricing)
- [OpenAI Realtime API Docs](https://platform.openai.com/docs/guides/realtime)
- [OpenAI gpt-realtime-1.5 Model](https://developers.openai.com/api/docs/models/gpt-realtime-1.5)
- [OpenAI Voice Agents Guide](https://developers.openai.com/api/docs/guides/voice-agents)
- [OpenAI Introducing gpt-realtime](https://openai.com/index/introducing-gpt-realtime/)
- [OpenAI VAD Documentation](https://platform.openai.com/docs/guides/realtime-vad)
- [ElevenLabs Conversational AI](https://elevenlabs.io/conversational-ai)
- [ElevenLabs Pricing](https://elevenlabs.io/pricing/api)
- [ElevenLabs Pricing Cut Announcement](https://elevenlabs.io/blog/we-cut-our-pricing-for-conversational-ai)
- [ElevenLabs Voice Design](https://elevenlabs.io/voice-design)
- [ElevenLabs Voice Cloning](https://elevenlabs.io/voice-cloning)
- [ElevenLabs Latency Optimization](https://elevenlabs.io/blog/how-do-you-optimize-latency-for-conversational-ai)
- [Vapi.ai Pricing](https://vapi.ai/pricing)
- [Vapi AI Review 2026 (Lindy)](https://www.lindy.ai/blog/vapi-ai)
- [LiveKit Pricing](https://livekit.com/pricing)
- [LiveKit Agents GitHub](https://github.com/livekit/agents)
- [LiveKit Turn Detection Blog](https://livekit.com/blog/turn-detection-voice-agents-vad-endpointing-model-based-detection)
- [LiveKit Semantic Turn Detector](https://blog.livekit.io/using-a-transformer-to-improve-end-of-turn-detection)
- [Deepgram Pricing](https://deepgram.com/pricing)
- [Deepgram Voice Agent API](https://deepgram.com/learn/voice-agent-api-generally-available)
- [Deepgram Aura-2 TTS](https://deepgram.com/learn/introducing-aura-2-enterprise-text-to-speech)
- [Google Gemini API Pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Google Gemini Live API Overview](https://docs.cloud.google.com/vertex-ai/generative-ai/docs/live-api)
- [Gemini 3.1 Flash Live Announcement](https://blog.google/innovation-and-ai/technology/developers-tools/build-with-gemini-3-1-flash-live/)
- [Hume AI Pricing](https://www.hume.ai/pricing)
- [Hume AI EVI](https://www.hume.ai/empathic-voice-interface)
- [Hume AI Octave TTS Prompting Guide](https://www.hume.ai/blog/octave-tts-prompting-guide)
- [Hume AI Custom Character Voices](https://www.hume.ai/blog/creating-custom-character-voices-with-ai)
- [Hume AI + Anthropic](https://claude.com/customers/hume)
- [Retell AI Pricing](https://www.retellai.com/pricing)
- [Retell AI Platform Comparison](https://www.retellai.com/resources/voice-ai-platform-pricing-comparison-2025)
- [Play.ai](https://play.ai/)
- [PlayHT Pricing](https://play.ht/pricing/)
- [Anthropic Claude Voice Mode](https://www.datastudios.org/post/claude-voice-features-explained-current-status-and-upcoming-real-time-updates)
- [ElevenLabs + Claude Cookbook](https://platform.claude.com/cookbook/third-party-elevenlabs-low-latency-stt-claude-tts)
- [OpenAI Realtime Latency Measurements](https://webrtchacks.com/measuring-the-response-latency-of-openais-webrtc-based-real-time-api/)
- [Skywork AI Cost Calculator](https://skywork.ai/blog/agent/openai-realtime-api-pricing-2025-cost-calculator/)
- [GPT Realtime Mini Pricing Breakdown](https://www.eesel.ai/blog/gpt-realtime-mini-pricing)
