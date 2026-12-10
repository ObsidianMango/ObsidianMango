export const TILE_SIZE = 48;
export const TAKE_SECONDS = 35;
export const FIGURES = ["I", "II", "III"];

export const GHOST_COLORS = ["#83e2cf", "#e9a8bd", "#b8b7f6"];

export const scenes = [
  {
    name: "The Empty Stage",
    brief: "Put a ghost on switch I. While it holds the gate open, make for the lit exit.",
    hint: "Stand on I and press Cut & rewind. On the new take, wait for your ghost to reach the switch, then walk through the gate.",
    echoes: 1,
    gates: { A: "a" },
    palette: { floor: "#44342a", seam: "#2d211d", edge: "#8f6649", wall: "#635143", trim: "#aa7754", light: "#ffd593" },
    map: [
      "#################",
      "#.......#.......#",
      "#.......#.......#",
      "#..o....#.......#",
      "#.......#.......#",
      "#.s.....A....e..#",
      "#.......#.......#",
      "#....a..#...o...#",
      "#.......#.......#",
      "#.......#.......#",
      "#################",
    ],
  },
  {
    name: "Double Exposure",
    brief: "The gate needs switches I and II at the same time. Give each ghost a mark.",
    hint: "Finish your first take on I and your second take on II. Both ghosts will run together as soon as you move.",
    echoes: 2,
    gates: { A: "ab" },
    palette: { floor: "#424139", seam: "#292b26", edge: "#72795d", wall: "#53594d", trim: "#8f9474", light: "#f5d590" },
    map: [
      "#################",
      "#.......#.......#",
      "#..a....#.......#",
      "#.....o.#.......#",
      "#.......#.......#",
      "#.s.....A....e..#",
      "#.......#.......#",
      "#..o....#....o..#",
      "#.....b.#.......#",
      "#.......#.......#",
      "#################",
    ],
  },
  {
    name: "The Long Hall",
    brief: "Switch II sits beyond the first gate. Send your second ghost through it.",
    hint: "Record the take on I first. Walk through its gate to II and cut again. Let both ghosts reach their marks on the third take.",
    echoes: 2,
    gates: { A: "a", B: "b" },
    palette: { floor: "#423637", seam: "#2c2325", edge: "#895e59", wall: "#66504d", trim: "#a57971", light: "#ffd4a1" },
    map: [
      "#################",
      "#.....#....#....#",
      "#.....#....#..e.#",
      "#...o.A....#....#",
      "#.....#..b.#....#",
      "#.s...#....#....#",
      "#.....#....B....#",
      "#.....#....#....#",
      "#..a..#....#..o.#",
      "#.....#....#....#",
      "#################",
    ],
  },
  {
    name: "Crosscut",
    brief: "Two gates. One ghost. Give it time on switch I before it moves to switch II.",
    hint: "In one take, stand on I for about four seconds, then go to II and cut. On the new take, get through the first gate during that pause.",
    echoes: 1,
    gates: { A: "a", B: "b" },
    palette: { floor: "#393946", seam: "#222431", edge: "#696c8a", wall: "#4c4e63", trim: "#7f819c", light: "#ffce9c" },
    map: [
      "#################",
      "#.....#....#....#",
      "#..a..#....#....#",
      "#.....A....#....#",
      "#.....#....#..e.#",
      "#.s...#....#....#",
      "#.....#....#....#",
      "#....o#....#....#",
      "#..b..#....B....#",
      "#.....#....#....#",
      "#################",
    ],
  },
  {
    name: "Final Cut",
    brief: "Chain three takes across the soundstage. Keep all three switches held to open the final gate.",
    hint: "Cut on I, then on II, then on III. Switch II opens the gate below it. On your fourth take, retrace the route to III and cross the last gate.",
    echoes: 3,
    gates: { A: "a", B: "b", C: "abc" },
    palette: { floor: "#3e3430", seam: "#241e1e", edge: "#94634a", wall: "#624943", trim: "#a38165", light: "#ffcc83" },
    map: [
      "#################",
      "#.....#....#..e.#",
      "#..a..#..b.#....#",
      "#.....A....#....#",
      "#...o.#....#....#",
      "#.s...#....#....#",
      "#.....###B##....#",
      "#.....#....#....#",
      "#.....#..c.C....#",
      "#.....#....#..o.#",
      "#################",
    ],
  },
];

export function describeScene(scene) {
  const stage = { ...scene, start: null, exit: null, plates: [], doors: [] };
  for (const [y, row] of scene.map.entries()) {
    for (const [x, tile] of [...row].entries()) {
      const position = { x: x + 0.5, y: y + 0.5 };
      if (tile === "s") stage.start = position;
      if (tile === "e") stage.exit = position;
      if ("abc".includes(tile)) {
        stage.plates.push({ ...position, id: tile, label: FIGURES["abc".indexOf(tile)] });
      }
      if (scene.gates[tile]) {
        stage.doors.push({
          ...position,
          id: tile,
          open: false,
          label: [...scene.gates[tile]].map((id) => FIGURES["abc".indexOf(id)]).join(" + "),
          switches: [...scene.gates[tile]],
          horizontal: scene.map[y - 1][x] === "." && scene.map[y + 1][x] === ".",
        });
      }
    }
  }
  return stage;
}
