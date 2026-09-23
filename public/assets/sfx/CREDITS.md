# Sound credits

All files in this folder were generated with the ElevenLabs API by `scripts/gen-sfx.mjs`
(sound effects: `eleven_text_to_sound_v2`; speech via text-to-speech and music via the music API when the key permits,
otherwise via the sound-effects endpoint). Post-processing (silence trim on one-shots, loudness normalisation, crossfade
for loops the API could not loop natively) was done with ffmpeg. See `manifest.json` for per-file details.

| File | Kind | Method | Loop | Duration (s) | Prompt |
| --- | --- | --- | --- | --- | --- |
| `toggle_switch.mp3` | sfx | sound-generation | no | 0.16 | Heavy metal aircraft toggle switch flicked, sharp click with spring. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `push_button.mp3` | sfx | sound-generation | no | 0.39 | Chunky backlit cockpit push button pressed, plastic click. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `knob_detent.mp3` | sfx | sound-generation | no | 0.20 | Single tiny detent click of a rotary knob. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `knob_turn.mp3` | sfx | sound-generation | no | 0.75 | Rotary knob turned through several ratchet detents, series of small clicks. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `breaker_pull.mp3` | sfx | sound-generation | no | 0.48 | Loud sharp click: a push-pull circuit breaker button yanked out of an aircraft cockpit panel, crisp metallic pop. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `breaker_push.mp3` | sfx | sound-generation | no | 0.19 | Aircraft circuit breaker pushed back in, firm click. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `lever_clunk.mp3` | sfx | sound-generation | no | 0.70 | Heavy landing gear lever slammed down into detent, big metallic clunk. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `lever_slide.mp3` | sfx | sound-generation | no | 0.76 | Heavy metal lever sliding through a metal gate, scraping slide. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `keypad_beep.mp3` | sfx | sound-generation | no | 0.30 | Avionics keypad button beep, clean short electronic beep. Isolated, dry, no music. |
| `crank.mp3` | sfx | sound-generation | no | 0.92 | Trim wheel hand crank turned, ratcheting mechanical clicks. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `cover_flip.mp3` | sfx | sound-generation | no | 0.13 | Spring-loaded guarded switch cover flipped open, plastic snap. Close-mic'd, dry, isolated single sound effect, no music, no reverb. Mechanical aviation cockpit hardware. |
| `paper.mp3` | sfx | sound-generation | no | 0.51 | Laminated plastic checklist card handled and flipped, crisp rustle. Close-mic'd, dry, isolated, no music. |
| `whoosh_soft.mp3` | sfx | sound-generation | no | 0.46 | Soft short air whoosh, subtle swish for a camera move. Isolated, no music. |
| `module_solved.mp3` | sfx | sound-generation | no | 0.83 | Satisfying success sound: heavy relay clunk followed by a bright two-tone confirmation chime, like a system coming back online. Isolated game sound effect, no music. |
| `strike.mp3` | sfx | sound-generation | no | 1.06 | Harsh aggressive electronic error buzzer with a mechanical jolt, failed system and a short warning horn blast. Isolated game sound effect, no music. |
| `master_caution.mp3` | sfx | sound-generation | no | 1.04 | Airliner cockpit master caution alert: triple electronic chime, ding ding ding. Isolated game sound effect, no music. |
| `master_warning_loop.mp3` | sfx | sound-generation | yes | 3.00 | Continuous airliner cockpit master warning alarm, repeating fire bell style ringing alarm, steady rhythm. Isolated, no music. |
| `stall_shaker_loop.mp3` | sfx | sound-generation | yes | 3.00 | Aircraft stick shaker stall warning, loud continuous mechanical rattling vibration of the control column. Isolated, no music. |
| `seatbelt_chime.mp3` | sfx | sound-generation | no | 0.89 | Airliner cabin seatbelt sign chime, single soft two-tone ding. Isolated, no music. |
| `needy_alert.mp3` | sfx | sound-generation | no | 0.51 | Urgent two-tone electronic alert beeps, a system needs attention. Isolated game sound effect, no music. |
| `timer_tick.mp3` | sfx | sound-generation | no | 0.20 | Single crisp digital clock tick, very short electronic click. Isolated, dry, no music. |
| `timer_tick_fast.mp3` | sfx | sound-generation | no | 0.20 | Single high-pitched urgent digital tick, very short sharp electronic blip. Isolated, dry, no music. |
| `radio_squelch_on.mp3` | sfx | sound-generation | no | 0.30 | VHF aviation radio squelch break, very short burst of static as a transmission starts. Isolated, no voices, no music. |
| `radio_squelch_off.mp3` | sfx | sound-generation | no | 0.40 | VHF aviation radio squelch tail, short static burst with a roger beep as a transmission ends. Isolated, no voices, no music. |
| `radio_static_loop.mp3` | sfx | sound-generation | yes | 4.00 | Quiet steady VHF radio background hiss with faint occasional crackle. No voices, no music. |
| `radio_connect.mp3` | sfx | sound-generation | no | 2.00 | Radio tuning into a channel: dial sweeping through static and whistles, then locks onto a clear carrier. No voices, no music. |
| `engine_drone_loop.mp3` | sfx | sound-generation | yes | 8.00 | Inside a jet airliner cockpit at cruise: deep constant engine drone and airflow rumble. Seamless ambience, no music, no voices. |
| `rain_windshield_loop.mp3` | sfx | sound-generation | yes | 8.00 | Heavy rain hammering an aircraft cockpit windshield plus strong wind. Seamless ambience, no music, no voices. |
| `turbulence_rattle.mp3` | sfx | sound-generation | no | 2.78 | Aircraft turbulence inside the cabin: fuselage creaks, overhead bins and cockpit fittings rattling and shaking. No voices, no music. |
| `thunder_near.mp3` | sfx | sound-generation | no | 4.49 | Very close violent thunder crack followed by a heavy rumble. No rain, no music. |
| `thunder_far.mp3` | sfx | sound-generation | no | 5.65 | Distant rolling thunder, long low rumble. No music. |
| `wipers_loop.mp3` | sfx | sound-generation | yes | 3.00 | Aircraft windshield wipers running at high speed, rhythmic heavy thumps and swishes. No music. |
| `crash.mp3` | sfx | sound-generation | no | 4.04 | Cartoonish but big plane crash: descending falling whistle, huge crunching impact, metal debris clattering, then a single last metal clang. No music. |
| `touchdown.mp3` | sfx | sound-generation | no | 4.85 | Airliner landing: tyres chirp and thump onto the runway, then reverse thrust roar winding down. No music. |
| `applause.mp3` | sfx | sound-generation | no | 4.92 | Airplane cabin full of passengers cheering and applauding in relief, whoops and clapping. No music. |
| `coffee_slurp.mp3` | sfx | sound-generation | no | 1.05 | Someone loudly slurping hot coffee from a mug, close to a microphone. Isolated, no music. |
| `nails_tapping.mp3` | sfx | sound-generation | no | 1.73 | Long acrylic fingernails impatiently tapping on a desk, rhythmic clicking drumming. Close-mic'd, isolated, no music. |
| `gpws_pull_up.mp3` | tts | sound-generation | no | 1.89 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "PULL UP, PULL UP". Flat monotone computerized aviation alert voice, no music. |
| `gpws_terrain.mp3` | tts | sound-generation | no | 1.72 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "TERRAIN, TERRAIN". Flat monotone computerized aviation alert voice, no music. |
| `gpws_sink_rate.mp3` | tts | sound-generation | no | 0.60 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "SINK RATE". Flat monotone computerized aviation alert voice, no music. |
| `gpws_too_low.mp3` | tts | sound-generation | no | 1.54 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "TOO LOW, GEAR". Flat monotone computerized aviation alert voice, no music. |
| `gpws_minimums.mp3` | tts | sound-generation | no | 0.43 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "MINIMUMS". Flat monotone computerized aviation alert voice, no music. |
| `gpws_retard.mp3` | tts | sound-generation | no | 1.65 | Robotic synthetic male cockpit ground proximity warning system voice clearly saying "RETARD, RETARD". Flat monotone computerized aviation alert voice, no music. |
| `music_hold.mp3` | music | music | yes | 30.08 | Cheesy, slightly out-of-tune corporate "please hold" elevator muzak. Smooth jazz with a cheap, thin synth lead, soft electric piano, lazy bass and brushed drums. Instrumental, loopable, steady tempo, no intro or ending. |
| `music_tension.mp3` | music | music | yes | 30.08 | Tense, pulsing low synth bass ostinato with taiko drum percussion, dark cinematic tension bed for a video game. Not melodic, sparse mid-range to leave room for dialogue. Instrumental, loopable, steady tempo, no intro or ending. |
