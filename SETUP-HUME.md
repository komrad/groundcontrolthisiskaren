# Hume AI EVI Setup Guide

This game uses **Hume AI EVI 3** for Karen's voice. You need a Hume API key and an EVI configuration ID.

## 1. Create a Hume AI Account

Sign up at [hume.ai](https://www.hume.ai/) and get your API key from the dashboard.

## 2. Create the Karen Voice

Generate a custom Karen voice using Octave TTS:

```bash
curl -s -X POST https://api.hume.ai/v0/tts \
  -H "X-Hume-Api-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "utterances": [
      {
        "text": "Ground Control, this is Karen. What do you want, I am on my break. Look, I do not have all day, the HOA meeting starts in twenty minutes and Brenda already emailed me three times about the fence situation.",
        "description": "The speaker is a whiny, nasally, passive-aggressive suburban woman in her late 40s. She speaks with barely contained irritation, sighing frequently. Her voice drips with condescension, as if every word is a huge inconvenience. She has the tone of someone who is perpetually about to ask for a manager."
      }
    ],
    "format": {
      "type": "mp3"
    },
    "num_generations": 3
  }' | python3 -c "
import json, sys, base64
d = json.load(sys.stdin)
for i, gen in enumerate(d['generations']):
    gid = gen['generation_id']
    audio = base64.b64decode(gen['audio'])
    fname = f'karen_voice_{i+1}.mp3'
    with open(fname, 'wb') as f:
        f.write(audio)
    print(f'Generation {i+1}: {fname} (id: {gid})')
"
```

Listen to the generated mp3 files and pick your favorite.

This returns multiple generations. Listen to them and pick the best one.

Save your preferred voice using its `generation_id`:

```bash
curl -X POST https://api.hume.ai/v0/tts/voices \
  -H "X-Hume-Api-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Karen",
    "generation_id": "YOUR_CHOSEN_GENERATION_ID"
  }'
```

Note the returned voice `id` (a UUID) for the next step.

## 3. Create the EVI Configuration

Now create the EVI config that references your custom Karen voice:

```bash
curl -s -X POST https://api.hume.ai/v0/evi/configs \
  -H "X-Hume-Api-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "evi_version": "3",
    "name": "karen-ground-control",
    "voice": {
      "provider": "CUSTOM_VOICE",
      "name": "Karen"
    },
    "language_model": {
      "model_provider": "ANTHROPIC",
      "model_resource": "claude-sonnet-4-20250514",
      "temperature": 0.8
    },
    "ellm_model": {
      "allow_short_responses": true
    },
    "timeouts": {
      "inactivity": { "enabled": true, "duration_secs": 300 },
      "max_duration": { "enabled": true, "duration_secs": 360 }
    }
  }'
```

The response will include an `id` field — this is your **Config ID**.

### Alternative: Use a built-in voice

If you want to skip custom voice creation and use a Hume built-in voice instead:

```bash
curl -X POST https://api.hume.ai/v0/evi/configs \
  -H "X-Hume-Api-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "evi_version": "3",
    "name": "karen-ground-control",
    "language_model": {
      "model_provider": "ANTHROPIC",
      "model_resource": "claude-sonnet-4-20250514",
      "temperature": 0.8
    },
    "ellm_model": {
      "allow_short_responses": true
    },
    "timeouts": {
      "inactivity": { "enabled": true, "duration_secs": 300 },
      "max_duration": { "enabled": true, "duration_secs": 360 }
    }
  }'
```

This uses Hume's default EVI voice. It won't sound like Karen, but works for testing the integration.

## 4. Run the Game

```bash
npx serve .
```

Enter your Hume API key and Config ID on the title screen.

## Pricing

At the Hume Pro plan ($70/mo), you get 1,200 EVI minutes included. Each 5-minute game session costs roughly $0.20-$0.30 at overage rates. See [hume.ai/pricing](https://www.hume.ai/pricing) for current rates.
