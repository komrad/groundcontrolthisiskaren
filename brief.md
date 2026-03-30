**Ground Control, This is Karen**

I want to make a simple web game in the vein of Keep Talking and Nobody Explodes (asynchronous co-op) with some differences.

It’s called ‘Ground Control, This is Karen’ and the player is tasked with needing to land a plane successfully in an emergency situation, while communicating with a bitchy ground control lady, that’s really bad at communicating.

The main view is a plane cockpit with different modules that need to be solved before the plane crashes.

Similar to Keep Talking and Nobody Explodes, there is a manual on how to solve different modules / controls on the plane, with the difference that the modules are more plane-related and not bomb-related.

Now here’s the big difference; instead of another human player reading the manual (the expert), I want to feed the manual to an LLM and have a live voice agent (preferably one with some whiny Karen voice) to act as ground control / the expert. This is an extra hurdle for the player to stay patient and resilient under pressure.

The overarching goal is to have both the Karen and the player transcribed and to have an AI-powered analysis done for the player’s communication, which can become a leadership training or HR candidate assessment tool for communicating under pressure. For this project I just need the transcripts as output of the game (nothing more).

- style: cartoony and fun, quirky. Bold and expressive coloring. 
- rounds take 5 minutes by default
- let’s start with 3 distinct module for the first version of the game. Reach the same level of depth and randomization potential as a typical KTANE module (i.e. a wires or symbols module), but keep it unique and distinct enough to match our plane theme
- Ensure you also write the instruction manual that we can feed into the LLM
- tech: the game screen itself can be really basic at first, just a static 2d web-based environment of a plane cockpit where you give the impression of an emergency through animation and sound. The interactions should happen with simple mouse / touchpad operation, with rich animations upon interaction
- It could also be a ThreeJS environment, but keep it simple
- just like KTANE, give the player 2 mistakes, before the plane crashes
- for interaction with the live voice agent, I want to use OpenAI’s Realtime API, there needs to be some research which tools to pick
- I want some telephone-ish effect on top of the voice, so it sounds like a more genuine ground control
- The LLM will need to have some basic system prompt to always be annoyed and gaslighting, to be oblivious to the emergency situation and to always open with ‘Ground Control, This is Karen’ and to give the player barely enough instructions to succeed at their mission


