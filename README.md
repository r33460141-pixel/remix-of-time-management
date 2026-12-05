# Speedrun

I want to make a game that improves the user's time management skills. Make it a first person escape room game with a rectangle representing the user's hand and a hot bar on the bottom. everything is made of square blocks, even the walls and floor. Let the player place blocks down to mark where they went and to go faster. The blocks should appear in their hotbar and go down when you place them. There will be a maze at the end where the blocks could be useful to locate where they have already went. Before the game, let the player estimate how long the game might take. There will be 2 rounds, where the player will do the same thing againt but their second time will be on a leaderboard. The goal of the game is to make it to a room with a portal to get out and the player needs to collect 12 eyes to finish it. The player needs to collect 12 eyes in chests and also solve math problems that are randomly around the room on signs. The answer should be multiple choice and each answer should be assigned a letter. The letters should make a 6 letter word. add the ability for the player to guess the word but a wrong guess can cause 30 seconds to be added to their time

Locked, from the design I drew with you (take-warm-stone, saved as "Block Escape Room - Warm stone (take-warm-stone) screen"; its picture and file are attached):
- Look: warm stone. Minecraft-style full cube blocks, each with a full dark outline and its own texture, so no two neighbouring blocks match and no single texture runs across a wall. Dark brown-grey stone walls and ceiling, tan floor blocks, a dim warm vignette, the torch and chest as the warm focal points. Use the two screenshots attached as the look reference for texture and mood.
- Hand: the exact black blocky silhouette from the first attached screenshot, in the bottom-right corner, same shape, colour and texture. Do not change its skin to stone or anything else. The user said: "the hand is okay in image one" and "you changed the skin of the hand again. make it like image one."
- Blocks: full cubes, as tall as they are wide, never half-height. User said: "don't make blocks half tall. The outlines need to be full blocks." Blocks are about three times larger than the first renders.
- Sign: a flat panel lying in the same plane as the wall it hangs on, following that wall's perspective, in the dark blocky style of the hand. User said: "make it the same direction as the wall" and "The sign is good on image one but make it the same direction as the wall."
- Layout, first-person view: timer top-left showing only the time (02:14), with no label. Eye count top-right as an eye icon with just the number collected (3), like the stone stack's 64. No fraction such as 3/12 on screen. Hotbar: 9 slots, dark translucent panels, slot one holds 64 stone and is selected, the other slots are empty. No eye count in the hotbar. Crosshair at centre.
- Navigation: the player moves with WASD and turns with the mouse, like Minecraft. User said: "make sure the player can move with wasd and turn using the mouse like minecraft."
- Maze: the whole escape room is a maze, not only its end. User said: "make it so the entire escape room is a maze."
- Waypoint: after the player guesses the word correctly, a purple waypoint marker appears at the top-centre with an arrow and the distance to the portal (for example 14 blocks). User said: "after guessing the word, you get a waypoint to the portal."
- Not a sandbox: the player does not build the map themselves. User said: "dont make it a sandbox game." Blocks are still placed and go down in the hotbar as in the original request.

Open, for you to decide and build so it works end to end: the maze layout and generation, the chests, eyes and math signs placement, the 6-letter word logic, the estimate screen, the leaderboard storage, timer penalties, and the layouts for devices other than desktop.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://speedrungame.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c243a30d-cb4c-48b9-b029-f94cdb520489).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
