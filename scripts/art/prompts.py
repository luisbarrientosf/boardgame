ST="Award-winning epic high fantasy digital painting, confident painterly brushwork, luminous vivid color, cinematic dramatic lighting with strong rim light, rich detail and texture on the subject, deep atmospheric background, dynamic heroic composition, one clear centered subject: "
END=""
W=" Palette: warm gold, ivory and pale blue morning sky."
U=" Palette: deep ocean blue, turquoise and silver light."
B=" Palette: violet, black and cold moonlight, with glowing purple mist, subject well lit."
R=" Palette: molten orange, crimson and charcoal, glowing embers in the air."
G=" Palette: emerald, moss and golden sunbeams through leaves."
P={}
def a(c,pal,**k):
    for n,t in k.items(): P[f'{c}-{n[1:]}']=ST+t+'.'+pal+END
a('DAW',W,
_01="a young squire in simple tabard holding up a bright glowing lantern on a misty battlefield at dawn",
_02="a swift female scout rider on a white horse galloping across golden fields at sunrise",
_03="a determined shield maiden acolyte braced behind a huge ornate tower shield glowing with light",
_04="a knight in gilded armor with a long golden trident pike, standing guard, banners behind",
_05="a majestic white lynx with a glowing golden halo behind its head, leaping over marble steps",
_06="a stern armored cathedral warden with a great key and halberd before gigantic cathedral doors",
_07="a female captain in sun-emblazoned armor hurling a spear made of burning sunlight",
_08="an ivory white gryphon with spread wings perched on a high cathedral spire above clouds",
_09="a gigantic stone and gold colossus statue walking, guarding a fortress gate, tiny soldiers at its feet",
_10="a noble paladin in radiant golden plate armor raising a sword of light, cape flowing",
_11="a seraph angel with six white wings singing among floating golden bells in the morning sky",
_12="a colossal archon, a faceless celestial being in white and gold armor with radiant wings and a sun disc behind",
_13="a desert lancer in white robes riding an armored camel charging over sand dunes with a banner",
_S01="a kind priestess in white robes kneeling beside a resting knight, both her palms over his chest plate glowing with warm golden healing light, sparks rising",
_S02="a gigantic translucent golden magic shield dome protecting a lone knight from arrows and fire",
_S03="a pillar of holy light striking down from the clouds onto a battlefield, shockwave",
_S04="an intense beam of white light from a sun-shaped magic circle disintegrating a dark demon into particles")
a('TID',U,
_01="a playful small water sprite made of sea water splashing over ocean waves, glowing eyes",
_02="a giant ancient spiral shell creature with one watchful eye sitting on a coral reef underwater",
_03="a humanoid guardian grown out of red and pink coral, holding a coral shield underwater",
_04="a young robed sea mage raising a towering wave with her staff on a stormy shore",
_05="an electric eel glowing with bright lightning arcs twisting through dark deep water",
_06="a blue dragon-like drake emerging from thick fog above a harbour",
_07="a giant deep-sea squid monster with glowing lights, tentacles around a sunken ship",
_08="a young kraken with thick tentacles climbing over rocks and smashing a small pier",
_09="a powerful storm djinn made of swirling clouds and lightning bursting out of a glass bottle",
_10="a gigantic ancient turtle with a pearl covered shell and a small ruined temple on its back, wading through the sea",
_11="a proud female admiral in ornate blue naval coat on the prow of a magical warship, waves rising at her command",
_12="a titanic leviathan whale monster breaching from the abyss under a storm, a tiny ship beside it",
_13="a beautiful river naiad mermaid archer aiming a bow of water in a clear rushing river",
_S01="a knight safe inside a shimmering bubble sphere of swirling sea water",
_S02="a warrior surfing on a rushing magical river current shaped like galloping horses",
_S03="a huge sharp lance of ice flying forward, shattering, frost trail, close-up",
_S04="a crystal ball with swirling arcane runes and light held between the hands of a hooded mage")
a('DSK',B,
_01="a huge undead rat with glowing violet eyes crawling over tombstones",
_02="an ashen zombie thrall in broken chains shambling through a foggy cemetery",
_03="a hunched hooded scavenger with a sack collecting giant bones in a misty marsh",
_04="a monstrous fanged bat with spread wings in front of a full moon",
_05="a gigantic spider lurking on silver webs inside a gothic crypt",
_06="a swamp ghoul with long claws rising from a glowing bog",
_07="an empty haunted suit of black knight armor filled with violet ghost fire, holding a greatsword",
_08="a hulking plague brute in rusted armor with green-violet fumes, carrying a massive club",
_09="an elegant vampire countess in a black and crimson gown with a goblet, on a gothic balcony at night",
_10="a grim reaper in a tattered dusk-coloured cloak swinging a glowing scythe through a field of wheat",
_11="an undead lich king with a crown and glowing staff on a throne in a flooded crypt",
_12="a colossal ash-grey dragon with tattered wings breathing violet fire above a ruined gothic city",
_13="a colossal black scorpion seen from the front on night desert dunes, two huge pincers raised, long segmented tail with a glowing violet stinger arched overhead, full moon behind",
_S01="a pale vampire lord holding up an ancient parchment scroll sealed with a glowing crimson rune, ribbons of red light swirling around it",
_S02="ghostly spirits being pulled out of a warrior into a dark sorcerer's hand",
_S03="a cloaked assassin dissolving into shadows between two pools of darkness",
_S04="an ominous coffin opening with skeletal hands and violet light, a giant spectral skull above")
a('EMB',R,
_01="a mischievous small red imp juggling sparks and flames, grinning",
_02="a crazy goblin with a big burning torch and a lit bomb, laughing",
_03="a furious shirtless berserker with burning axes charging through flames",
_04="a cute but dangerous puppy made of cracked magma rock with glowing lava seams",
_05="a feathered raptor dinosaur with flaming claws sprinting, burning footprints",
_06="a muscular blacksmith brawler with glowing red-hot metal gauntlets punching, forge behind",
_07="an enormous ogre of volcanic rock emerging from an erupting volcano",
_08="a champion gladiator in burning bronze armor raising a flaming sword in an arena",
_09="a fearsome warlord with a flaming heart in his armored chest and a huge war axe, army behind",
_10="a gigantic rhinoceros behemoth made of flowing lava and black rock charging",
_11="a red wyvern breathing a line of fire over burning hills, wings spread",
_12="a majestic phoenix with a crown of flames rising with huge blazing wings",
_13="a rugged mountain slinger warrior on a cliff whirling a sling with a burning stone",
_S01="a single bright bolt of fire shooting from a mage's open hand, close-up",
_S02="a raging warrior roaring with a red aura of fury exploding around him",
_S03="a knight charging forward at incredible speed leaving a long trail of fire",
_S04="a colossal fireball explosion engulfing a castle tower")
a('WLD',G,
_01="a giant beetle with a shell covered in moss and tiny mushrooms on a forest floor",
_02="a small fierce bear cub with thorny vines in its fur, roaring in a glade",
_03="a noble stag with huge antlers covered in green leaves and blossoms in a sunlit grove",
_04="a massive wild boar with bark-like armor hide charging through undergrowth",
_05="a giant green serpent made of vines coiled around a jungle temple",
_06="a huge bear with a small forest and roots growing on its back",
_07="a wooden guardian golem of ironbark with a glowing green core, arms crossed",
_08="a big wild forest troll with mossy skin swinging an uprooted tree",
_09="a primal giant mammoth with runes painted on it and huge tusks stomping through ferns",
_10="an ancient giant treant with a wise bearded face, walking through a misty forest",
_11="a colossal gorilla behemoth with leaves on its shoulders beating its chest above the jungle canopy",
_12="a world-sized tree titan with roots holding a mountain, birds flying around it, godlike scale",
_13="a hooded female ranger drawing a longbow hidden among thick green leaves",
_S01="magical green sprouts and flowers growing rapidly from a glowing seed, light swirling",
_S02="a warrior growing giant with glowing green muscles lifting a boulder over his head",
_S03="a druid's skin turning into protective oak bark armor with autumn leaves swirling",
_S04="a stampede of wild beasts, bison and stags, charging through a forest in dust and light",
_S05="a gigantic green tornado of leaves, branches and lightning tearing through a forest")
L=" A wide breathtaking landscape, no people."
P['LND-W']=ST+"a radiant meadow of white flowers with a distant golden cathedral at sunrise."+L+W+END
P['LND-U']=ST+"a misty turquoise lagoon with small islands and waterfalls."+L+U+END
P['LND-B']=ST+"a hollow dark swamp with dead twisted trees and a huge violet moon reflected in water."+L+B+END
P['LND-R']=ST+"a jagged volcanic peak with rivers of lava at sunset."+L+R+END
P['LND-G']=ST+"a lush verdant ancient forest grove with giant trees and sunbeams."+L+G+END
E2=" Epic high fantasy digital painting, painterly brushwork, cinematic lighting, highly detailed."
X={
'bg-key':"Two colossal armies' champions face each other across a floating stone arena with a glowing crystal in the middle: on the left a radiant golden winged knight, on the right a violet shadow dragon, stormy sky split between golden dawn and purple dusk."+E2,
'bg-hall':"Dark grand hall interior of an arcane citadel at night, tall gothic arches, blue and violet magical candles, shelves, empty floor in the center, soft fog, subtle, low contrast, dark edges."+E2,
'bg-table':"Top-down view of a dark ancient war table surface of black slate and aged bronze inlays, subtle engraved arcane circles, worn wood edges, very dark, even lighting, seamless flat surface, nothing on it."+E2,
'pack-booster':"A mysterious violet arcane crystal floating in an indigo nebula, surrounded by swirling magical energy and constellations, centered symmetrical composition."+E2,
'pack-vault':"An ornate golden royal vault door with a glowing amber sun emblem slightly open with brilliant light and treasure behind it, centered symmetrical composition."+E2,
'card-back':"Flat symmetrical ornate emblem, dark midnight blue leather book cover with intricate gold filigree, a five-pointed star crystal of five colors (white, blue, violet, red, green) in the center, perfectly symmetrical, front view, filling the whole image, no text."+" Painterly fantasy.",
'nexus-ally':"A floating giant blue-gold crystal nexus on a carved stone pedestal, glowing, isolated on pure black background, centered."+E2,
}
P.update(X)
rar='DAW-12 TID-12 DSK-12 EMB-12 WLD-12 DAW-10 DAW-11 TID-09 TID-11 DSK-09 DSK-11 EMB-09 EMB-11 WLD-09 WLD-11 DAW-S04 DSK-S04 WLD-S05'.split()
unc='DAW-05 DAW-07 DAW-09 DAW-S02 TID-05 TID-07 TID-10 TID-13 TID-S04 DSK-05 DSK-07 DSK-10 DSK-S03 EMB-05 EMB-08 EMB-10 EMB-13 EMB-S04 WLD-05 WLD-08 WLD-10 WLD-S03'.split()
ORDER=['bg-key','LND-W','LND-U','LND-B','LND-R','LND-G','card-back','pack-booster','pack-vault','bg-hall','bg-table']+rar+unc
ORDER+=[k for k in P if k not in ORDER]

FULL=set(rar)|{'LND-W','LND-U','LND-B','LND-R','LND-G'}
P['bg-key']="Wide cinematic epic fantasy key art: a radiant golden armored knight with wings of light on the far left and a violet shadow dragon on the far right face each other across a floating stone arena high above the clouds, a glowing crystal floating far away in the middle, sky blending from golden dawn on the left to purple stormy dusk on the right, empty calm space in the center."+E2
P['bg-hall']="Wide interior of a grand arcane citadel hall at night, tall gothic arches, distant stained glass glowing blue and violet, floating candles, polished dark stone floor, light fog, moody, dark and calm."+E2
P['bg-arena']="Wide view from above of a dark floating stone arena platform in a starry void, ancient bronze runes faintly glowing around the edges, purple and blue nebula clouds far below, dark vignette, empty center."+E2
P['bg-victory']="Wide triumphant golden dawn sky with rays of light bursting through clouds, floating banners and golden sparks, empty center."+E2
P['bg-defeat']="Wide sorrowful battlefield at dusk with broken swords and torn banners, dark crimson and violet clouds, ash falling, empty center."+E2
P['bg-store']="Wide interior of a magical card merchant shop at night, shelves with glowing crystals, scrolls and potions, warm lantern light, cozy and mysterious, blurred background."+E2
P['nexus-ally']="A tall floating blue crystal obelisk with golden rings orbiting it, on an ornate stone pedestal, glowing, centered, dark blue background."+E2
P['nexus-foe']="A tall floating crimson crystal obelisk with black iron rings orbiting it, on an ornate stone pedestal, glowing, centered, dark red background."+E2
del P['bg-table']
T=" Seamless top-down view texture of the ground seen from directly above, hand-painted fantasy game texture, even lighting."
P['ter-plains']="Short grass meadow with tiny flowers and dirt patches."+T
P['ter-forest']="Dense forest canopy tree tops, dark green."+T
P['ter-sand']="Golden desert sand with wind ripples."+T
P['ter-river']="Clear blue flowing river water with foam ripples."+T
P['ter-mountain']="Grey rocky mountain stone with cracks and snow patches."+T
ORDER=['EMB-12','LND-U','bg-key']+rar+[k for k in P if k.startswith('LND') or k[:3] in('bg-','ter','nex','pac','car')]+unc
ORDER=list(dict.fromkeys(ORDER)); ORDER+=[k for k in P if k not in ORDER]
# ---- Sakura Chronicles (spec 010): anime / manga look, one clear subject, realm palettes shared with Genesis.
AN="High quality modern anime key visual, clean confident line art, crisp cel shading with soft gradients, vibrant saturated color, expressive face, dynamic manga action pose, speed lines and glowing particles, cherry blossom petals in the air, detailed painted background, one clear centered subject, no text: "
N=" Palette: steel grey, white and cyan neon light, with a touch of pink cherry blossom."
def k(code,pal,text): P[f'SKR-{code}']=AN+text+'.'+pal
k('W01',W,"an adult shrine priestess in white and red robes holding a paper talisman wand that glows with healing light, in front of a torii gate at dawn")
k('W02',W,"a wandering ronin with a straw hat drawing his katana in a flash of golden light on a windy field")
k('W03',W,"a samurai in white and gold armor with crane feather ornaments, katana raised, white cranes flying behind")
k('W04',W,"a majestic shogun in radiant golden armor with a great horned helmet and a rising sun disc behind him, commanding with a war fan")
k('S01',W,"a glowing paper talisman floating in the air that freezes a dozen flying swords in place, golden seal circles")
k('U01',U,"a kunoichi ninja woman in blue armor and scarf running over the surface of the water, kunai in hand")
k('U02',U,"a cheerful student wizard with round glasses surrounded by floating open scrolls and glowing blue characters")
k('U03',U,"a mischievous kappa water spirit with a turtle shell and a water dish on its head, sitting on a river rock with a fishing hook")
k('U04',U,"a colossal eastern sea dragon with a long serpentine blue body, pearl in its claw, coiling out of giant waves in a storm")
k('S02',U,"a glowing eye opening over a floating ancient scroll, blue constellations and card shaped lights around it")
k('S03',U,"chains made of blue glowing paper seals wrapping around a struggling armored giant")
k('B01',B,"a masked ninja in black clothes crouched on a rooftop under a violet moon, a short blade in reverse grip")
k('B02',B,"an elegant fox spirit woman in a long layered purple kimono with nine glowing violet fox tails spread like a fan, moonlit garden")
k('B03',B,"a hulking oni demon with a cracked red mask, horns and a huge spiked iron club, purple mist")
k('B04',B,"an assassin in a torn black cloak leaping forward with a cursed katana burning with violet flames")
k('B05',B,"a stern old ninja grandmaster with a grey beard and dark armor, shadow clones standing behind him, arms crossed")
k('S04',B,"a spread of three black kunai knives flying toward the viewer with violet energy trails at midnight")
k('R01',R,"a laughing firework artisan in an orange festival coat launching colorful rockets from both hands, fireworks in the night sky")
k('R02',R,"a fierce female duelist in a crimson coat dashing forward with a thin red katana, trail of fire")
k('R03',R,"a confident female mecha pilot in a red pilot suit, arms crossed, standing in front of a giant red combat robot with glowing eyes")
k('R04',R,"a muscular martial arts master punching with a flaming dragon shaped energy aura around his fist")
k('R05',R,"a playful fox spirit made of orange fire with three flaming tails leaping over paper lanterns")
k('S05',R,"a warrior screaming while a huge golden and red energy aura explodes around his body, rocks floating, hair rising")
k('G01',G,"a chubby tanuki raccoon dog merchant with a straw hat and a huge backpack full of goods and lanterns, forest road")
k('G02',G,"a big calm panda monk with prayer beads holding a bamboo staff, bamboo forest")
k('G03',G,"an adult archer ninja in a green cloak aiming a short bow from a tree branch, leaves blowing in the wind")
k('G04',G,"a tiny white forest spirit with a round wooden mask face glowing softly, sitting on a mossy root")
k('G05',G,"a gigantic deer-like forest god with antlers like great blossoming trees, glowing eyes, walking above the forest")
k('S06',G,"thick glowing roots bursting out of the ground and grabbing the legs of an armored warrior")
k('C01',N,"a small porcelain clockwork doll with visible brass gears and a big key on its back, holding tiny scissors like a sword")
k('C02',N,"a small round flying courier robot with a propeller and a delivery bag full of cards, over a neon city")
k('C03',N,"a colossal round-shouldered stone and white porcelain golem machine with a single glowing cyan eye in a smooth faceless helmet, moss and glowing cyan runes on its body, holding a huge round shield, standing above a futuristic city")
k('C04',N,"a lone wandering swordsman with a long grey scarf and a scar, sword on his shoulder, walking under falling petals")
k('A01',N,"a giant taiko war drum on an ornate wooden stand emitting visible red shock waves, battlefield camp, no people")
k('A02',W,"a small sacred shrine under a giant blooming cherry tree glowing with warm healing light, no people")
k('A03',N,"a large japanese stone lantern with a guardian lion carved on it, glowing with a protective cyan barrier, no people")
k('A04',B,"a sinister cursed idol statue with many arms and a glowing violet eye on a dark altar with candles, no people")
k('A05',U,"a tower of floating scrolls and books arranged in a circle around a blue crystal inside an ancient library, no people")
k('A06',G,"a tall green war banner fluttering on a pole with swirling wind currents and leaves around it, hilltop, no people")
k('E01',N,"a simple elegant katana with a white grip resting on a wooden stand, gleaming blade, no people")
k('E02',W,"a long naginata polearm with a glowing moon shaped silver blade floating diagonally, golden light, no people")
k('E03',B,"a kusarigama sickle with a long chain swirling around it, violet flames, no people")
k('E04',N,"an ornate round shield shaped like a steel dragon head with glowing cyan eyes, floating, no people")
k('E05',N,"a pair of winged japanese sandals with small white wings and swirling wind, floating, no people")
k('E06',R,"a gigantic odachi great sword made of black steel with a burning lava edge stuck in the ground, fire around it, no people")
P['pack-sakura']="A radiant pink cherry blossom crystal floating in a night sky with neon petals and swirling light, centered symmetrical composition, modern anime illustration, clean line art, cel shading, vibrant color, no text."
FULL|={'SKR-W04','SKR-U04','SKR-B02','SKR-B05','SKR-R03','SKR-G05','SKR-C03','SKR-S05','SKR-A04','SKR-A05','SKR-E06'}
ORDER+=[x for x in P if x not in ORDER]
def size(k):
    if k.startswith('bg-'): return 1536,864
    if k in FULL or k.startswith('pack') or k=='card-back': return 640,896
    if k[:3] in('ter','nex'): return 512,512
    return 736,640

# Card backs of the profile page (spec 011). generate.py mirrors the left half, so they are truly symmetrical.
_BACK="Flat symmetrical ornate playing card back design, front view, filling the whole image, {} , intricate engraved border all around, perfectly symmetrical left and right, rich material texture, soft studio light, no text, no letters, no people. Painterly fantasy."
for _id,_d in {
 'dragon':"black and crimson dragon scale leather with polished copper filigree, a coiled golden dragon crest around a glowing ruby in the center",
 'moon':"deep violet velvet with engraved silver filigree, a large silver crescent moon holding a glowing amethyst star in the center, tiny stars around",
 'tide':"dark teal enamel with silver and pearl filigree shaped like curling waves, a glowing aquamarine drop inside a silver shell in the center",
 'forest':"dark emerald leather with antique gold leaf and vine filigree, a golden world tree with roots and a glowing green gem in the center",
 'sun':"ivory white lacquer with bright gold filigree, a radiant golden sun with long rays and a glowing topaz in the center",
 'sakura':"midnight indigo silk with pink cherry blossom branches and gold thread, a big pink blossom crystal in the center, japanese style ornament",
 'clockwork':"dark gunmetal steel plate with brass gears and rivets, a round brass astrolabe with a glowing cyan core in the center",
}.items():
    P['back-'+_id]=_BACK.format(_d)
    ORDER.append('back-'+_id)
_card_size=size
def size(k):
    return (640,896) if k.startswith('back-') else _card_size(k)
