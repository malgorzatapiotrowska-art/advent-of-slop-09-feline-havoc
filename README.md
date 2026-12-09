# Feline havoc

Day 9 of [Advent of AI Slop](https://advent-of-slop.quesma.com): a fat ginger cat versus a Christmas tree hung with
his favourite foods.

**Live:** https://malgorzatapiotrowska-art.github.io/advent-of-slop-09-feline-havoc/

Click an ornament (lasagne, spaghetti and meatballs, a giant meatball, pizza, a cheeseburger, a donut, an ice cream
cone or a taco) and the cat waddles over, wiggles and jumps for it. Higher ornaments are harder for a cat of his
build: when he gets one he eats it, and when he misses he slams into the tree, knocks ornaments off and smashes
them. Hit the tree enough and it comes down. Click the cat for his opinion; leave him alone and he helps himself.
"Redecorate the tree" starts over.

## Sources

None outside this repository. The cat, the room and every food ornament are drawn in code on a canvas, and the sounds
are made with the Web Audio API.

## How it was made

Made with Claude Opus 5.5 (Anthropic) running as an agent in the Claude app, from a one-line idea. Vite and
TypeScript, no other packages. Tokens used: not measured exactly; on the order of 150k for building and testing.
