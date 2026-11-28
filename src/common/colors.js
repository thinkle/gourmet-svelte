import Color from 'color';
let color

 export const wordColors = [
     // easter eggs...
     {matcher:/easter\b/i, color : {
         fg:'#6434b2',
         bg:'#dcf9a8'
     }},
     {matcher:/halloween/i, color : {
         bg:'#000000',
         fg:'#f97306',
     }},
     {matcher:/christmas/i, color : {
         bg : '#2b3d0a',
         fg: '#e3f2d9',
         accent: '#c8102e',
     }},

     // some whimsical ingredient matchers
     {matcher:/eggplant|aubergine|gh?anou/i, color: {bg:'#614051',fg:'#ffdcff'}, ingredient:true},
     {matcher:/chocolate|brownie|cocoa|\bfudge/i, color: {bg:'#5c3317',fg:'#e3cbb5'}},
     {matcher:/asparagus/i, color : {bg: '#87a96b', fg:'#edfdef'}, ingredient:true},
     {matcher:/spinach/i, color: {bg:'#455439',fg:"#deffcd"}},
     {matcher:/\bapple/i, color: {bg:'#ff0800',fg:'#ffdfee'}},
     {matcher:/tomato/i, color: {bg:'#9f0404',fg:'#ffd4c2'}},
     {matcher:/lemon/i,color:{bg:'#fff04d',fg:'#368321'}},
     {matcher:/orange/i,color:{fg:'#ffeed6',bg:'#f69813'}},
     {matcher:/pumpkin/i,color:{fg:'#5c3f00',bg:'#e19005'}, ingredient:true},
     {matcher:/avocado/i,color:{fg:'#181E10',bg:'#d7e869'}, ingredient:true},
     {matcher:/\bbirthday/i, color:{bg:'#ff9ecb',fg:'#5a0a35'}}, // bubblegum
     {matcher:/\beggs?\b|frittata|quiche|omelet/i, color:{bg:'#fffdf5',fg:'#3d2b00',accent:'#ffb800'}, ingredient:true}, // yolk on white
     {matcher:/blueberr|blackberr|\bberry\b|\bberries\b/i, color:{bg:'#3f3a8c',fg:'#e8e6ff'}}, // dusk
     {matcher:/strawberr|raspberr|cranberr|cherr/i, color:{bg:'#a4133c',fg:'#ffe1ea'}}, // crimson
     {matcher:/coffee|espresso/i, color:{bg:'#3b2a20',fg:'#f1d9b5'}}, // dark roast
     {matcher:/caramel|butterscotch|toffee|maple/i, color:{bg:'#c68e17',fg:'#2c1b00'}},
     {matcher:/coconut/i, color:{bg:'#f7f3e8',fg:'#5a3a22'}, ingredient:true},
     {matcher:/\blime|citrus/i, color:{bg:'#9acd32',fg:'#1d2d00'}},
     {matcher:/peppermint|\bmint\b/i, color:{bg:'#b8f2e6',fg:'#0b4f43'}},
     {matcher:/\bchili\b|con carne|tex-?mex|texas|southwest/i, color:{bg:'#a8431f',fg:'#8ff0e0'}}, // adobe and turquoise
     {matcher:/carrot/i, color:{bg:'#ed9121',fg:'#3b1700'}, ingredient:true},
     {matcher:/pineapple/i, color:{bg:'#f4c430',fg:'#2d5a1b'}, ingredient:true}, // gold with a green crown
     {matcher:/mango/i, color:{bg:'#ffb347',fg:'#7a1f00'}, ingredient:true}, // blush
     {matcher:/chile|jalape|chipotle|harissa|sriracha|sizzl|fajita/i, color:{bg:'#c8401a',fg:'#fff4e8'}}, // heat
     {matcher:/chickpea|chana|lentil|hummus|falafel/i, color:{bg:'#e0b84a',fg:'#3a2a00'}},
     {matcher:/\bbeans?\b/i, color:{bg:'#6b2d5c',fg:'#ffe8f6'}},
     {matcher:/turmeric/i, color:{bg:'#f2b01e',fg:'#4a2c00'}, ingredient:true},
     {matcher:/sweet potato|\byams?\b/i, color:{bg:'#e2762d',fg:'#3a1500'}, ingredient:true},
     {matcher:/squash|butternut/i, color:{bg:'#f0a04b',fg:'#5a2a00'}, ingredient:true},
     {matcher:/\bchard|\bkale|cabbage|brussels|bok choy|collard|broccoli|sprouts/i, color:{bg:'#2a7d4f',fg:'#e9ffe9'}}, // leafy greens
     {matcher:/basil|thyme|parsley|cilantro|fennel|herb|pesto|scallion|celery|cucumber/i, color:{bg:'#8fb339',fg:'#1b2d00'}},
     {matcher:/mushroom/i, color:{bg:'#7d6b7d',fg:'#fff8ff'}},
     {matcher:/potato|\broot\b/i, color:{bg:'#e3c16f',fg:'#4a3200'}},
     {matcher:/onion|shallot|leek|garlic/i, color:{bg:'#8e3b6f',fg:'#fde8f3'}},
     {matcher:/peanut|pecan|walnut|almond|pistachio|hazelnut/i, color:{bg:'#f3e2c7',fg:'#5b3a1a'}},
     
     {matcher:/salmon/i, color:{bg:'#fa8072',fg:'#4a1008'}, ingredient:true},
     {matcher:/\bcrab|lobster|shrimp|prawn|crawfish|crayfish/i, color:{bg:'#b8201a',fg:'#fff0e6'}, ingredient:true},
     {matcher:/\bsea\b|fish|squid|calamar|\bcod\b|scallop|seafood|tuna/i, color : {bg: '#0077BE',
                                                                          fg:'#dedefe'}}, // - ocean blue
     // courses
     {matcher:/cookie|bread|\brolls?\b/i, color:{bg:'#eed9a0',fg:'#4c2307'}}, // beige
     {matcher:/dessert/i, color: {bg:'#FF3366',fg:'#ffdede'}}, // red/pink
     {matcher:/salad/i, color: {bg:'#bdeabd',
                                fg:'#133f13'
                               }}, // green

     // cuisines...
     {matcher:/greek|greece|mediterr|moussaka|spanakopita|tzatziki|souvlaki|\bgyros?\b|pastitsio|avgolemono|dolmades|\bdolmas?\b|baklava|horiatiki|keftedes/i, color: {bg:'#0154C7',fg:'#ebf1ff'}},
     {matcher:/pasta|italy|italian|lasagn|spaghetti|fettuccin|linguin|\bpenne\b|rigatoni|ravioli|tortellin|gnocchi|carbonara|bolognese|marinara|alfredo|parmigiana|chicken parm|eggplant parm|piccata|marsala|osso buco|cacciatore|minestrone|focaccia|bruschetta|tiramisu|panna cotta|biscotti|cannoli|calzone|stromboli|pizza|polenta|arancini|caprese|puttanesca|amatriciana|saltimbocca|zabaglione/i, color: {bg:'#ce2b37',fg:'#fedeed'}},
     {matcher:/india|tandoor|paneer|samosa|\bnaan\b|chutney|\braita\b|pakora|\bsaag\b|palak|\baloo\b|\bgobi\b|\blassi\b|\bkheer\b|gulab jamun|jalebi|\bdosas?\b|\bidli|pulao|chapati|paratha|\bbhaji|\bvadas?\b|\brasam\b|sambar|butter chicken/i, color: {bg:'#FEB200',fg:'black'}}, // tumeric
     {matcher:/thai|pad see ew|pad kee mao|pad kra pao|drunken noodle|\blarb\b|\blaab\b|tom yum|tom kha|massaman|panang|green curry|red curry|som tam|satay|khao soi/i, color: {bg:'#fff194',fg:'#db5800'}}, // red/orange
     {matcher:/china|chinese|asian|lo mein|chow mein|chow fun|(?<!kimchi )fried rice|kung pao|gong bao|\bmapo\b|wonton|potsticker|soup dumpling|dim sum|\bbao\b|char siu|hoisin|szechuan|sichuan|hunan|cantonese|peking|general tso|sweet and sour|hot and sour|dan dan|mongolian beef|congee|\bjook\b|mooncake|egg foo/i, color: {bg:'#c51015',fg:'#F8D803'}}, // red/orange
     {matcher:/french|france|bouillabaisse|ratatouille|coq au vin|bourguignon|cassoulet|croissant|brioche|baguette|souffl|cr[eè]me br[uû]l[eé]e|gratin|dauphinois|ni[cç]oise|b[eé]arnaise|hollandaise|vichyssoise|madeleine|tarte tatin|clafoutis|profiterole|[eé]clair|\bmacarons?\b|confit|pot[- ]au[- ]feu|croque|tapenade/i, color: {bg:'#456990',fg:'#ffc501'}}, // queen blue
     {matcher:/mexic|\btacos?\b|burrito|enchilada|quesadilla|tamale|tostada|chilaquiles|pozole|posole|\bmole\b|carnitas|barbacoa|salsa|guacamole|\belotes?\b|horchata|nachos?\b|al pastor|cochinita|menudo|\bsopes?\b|huevos rancheros|birria|carne asada|pico de gallo/i,color:{bg:'#006847',fg:'#fdf1e0'}},     
     {matcher:/spanish|spain|paella|gazpacho|tapas|chorizo|bravas|croquetas|sangria|tortilla espa|romesco|manchego|jam[oó]n|crema catalana|\bpisto\b|fabada|padr[oó]n|alb[oó]ndigas|churro/i, color: {bg:'#FED76A',fg:'#6A1410'}}, 
     {matcher:/vietnam|\bpho\b|b[aá]nh|lemongrass|summer roll|g[oỏ]i cu[oố]n|n[uư][oớ]c ch[aấ]m|\bbun cha|\bbun bo|\bcom tam|\bbo luc lac/i, color:{bg:'#587a12',fg:'#f6ffd9'}},
     {matcher:/moroccan|tagine|african|ethiopia|berbere|jollof|shakshuka|harira|injera|doro wat|misir wot|bobotie|bunny chow|piri[- ]piri|peri[- ]peri|\bsuya\b|egusi|\bfufu\b|chakalaka|ras el hanout|chermoula|b?astilla|merguez|zaalouk/i, color:{bg:'#b5451b',fg:'#fff1de'}},
     {matcher:/lebanes|middle eastern|turkish|israel|tabbouleh|shawarma|persian|fattoush|kibbeh|kebab|kabob|kofta|kefta|kafta|manak(?:i|ee)sh|za.?atar|labneh|mujadd?ara|halloumi|\bshish\b|tahini|sumac|fesenjan|tahdig/i, color:{bg:'#1f6f6b',fg:'#e6fffb'}},
     {matcher:/cuban|venezuel|peru|brazil|colombia|cachapa|arroz|latin|caribbean|empanada|arepa|ropa vieja|picadillo|lomo saltado|ceviche|chimichurri|feijoada|pupusa|plantain|mofongo|tostones|maduros|sofrito|\bjerk\b|tres leches|dulce de leche|alfajor|pastelito|pastel[oó]n|coquito/i, color:{bg:'#ff7f50',fg:'#3b0d00'}},
     {matcher:/japan|ramen|udon|sushi|miso|teriyaki|tempura|\bsoba\b|katsu|gyoza|yakitori|okonomiyaki|onigiri|donburi|sukiyaki|shabu|yakisoba|edamame|matcha|mochi|tamago|\bdashi\b|ponzu|karaage|takoyaki|bento|\bnori\b|wasabi|sashimi|unagi|furikake|\byuzu\b/i, color:{bg:'#bc002d',fg:'#ffffff'}}, // the flag
     {matcher:/german|bavaria|austria|pennsylvania dutch|amish|\bdutch\b(?![\s-]*(?:ovens?|process))|shoofly|scrapple|fastnacht|schnitz|black forest|schnitzel|sp[aä]e?tzle|sauerbraten|bratwurst|sauerkraut|strudel|kuchen|pretzel|bretzel|brezel/i, color:{bg:'#232323',fg:'#ffce00',accent:'#dd0000'}}, // the flag: black, red, gold
     {matcher:/korea|bulgogi|bibimbap|kimchi|japchae|galbi|kalbi|tteok|gochujang|gochugaru|banchan|bossam|sundubu|jjigae|kimbap|gimbap|\bmandu\b|pajeon|dakgalbi/i, color:{bg:'#1c1c1c',fg:'#ff5a5f'}},
     {matcher:/swed|scandinav|norweg|danish|\bpolish\b|pepparkakor|finnish|finland|iceland|sm[oø]rrebr[oø]d|sm[oö]rg[aå]s|gravl?ax|gravad|lefse|lutefisk|[æa]e?bleskiver|kanelbull|cardamom bun|semla|k[oö]ttbullar|pierog|kielbasa|go[lł][aą]bki|\bbigos\b|p[aą]czki/i, color:{bg:'#00508a',fg:'#fecc02'}},
     // everyday dishes: the last resort before the plain brown
     {matcher:/curry|masala|tikka|korma|biryani|vindaloo|karahi|\bdal\b/i, color:{bg:'#1a1a1a',fg:'#ffc61a'}}, // curry powder
     {matcher:/soup|stew|chowder|bisque/i, color:{bg:'#a24936',fg:'#ffe8d9'}},
     {matcher:/\bpies?\b|galette|\btarts?\b|pastry|crust/i, color:{bg:'#e8b86d',fg:'#5a1f00'}},
     {matcher:/\bcakes?\b|cupcake|muffin|scone/i, color:{bg:'#c9b8f0',fg:'#2d1a5c'}},
     {matcher:/breakfast|pancake|waffle|crepe|\boats?\b/i, color:{bg:'#ffe5b4',fg:'#7a2e00'}},
     {matcher:/beef|steak|\bribs?\b|brisket|lamb|pork|sausage|bacon|\bham\b|roast/i, color:{bg:'#7b1e2b',fg:'#ffe3d6'}},
     {matcher:/chicken|turkey|poultry/i, color:{bg:'#fbe8c3',fg:'#7a3e00'}},
     {matcher:/mozzarella|parmesan|parmigiano|feta|pecorino|ricotta|burrata|queso fresco|goat cheese|chevre|\bbrie\b/i, color:{bg:'#f6f1e3',fg:'#2e5e3a'}},
     {matcher:/cheese|queso|cheddar|gouda|swiss|gruyere/i, color:{bg:'#ffa62b',fg:'#4a2200'}}, // cheddar
     {matcher:/yogurt|cream|dairy|\bmilk\b(?! street)/i, color:{bg:'#eef2f7',fg:'#25405f'}},
     {matcher:/pilaf|bulgur|quinoa|\brice\b|couscous|grain|risotto/i, color:{bg:'#f0dc9c',fg:'#4a3a10'}},
     {matcher:/winter|\bsnow|\bfrost(?!ing)/i, color:{bg:'#a8c5da',fg:'#0f2a3f'}},
     
 ]
wordColors.forEach(
    (wc)=>{
        if (!wc.color.fg) {
            wc.color.fg = generateContrast(wc.color.bg)
        } else if (!wc.color.bg) {
            wc.color.bg = generateContrast(wc.color.fg)
        }
        wc.color.accent ??= wc.color.fg;
        wc.contrast = Color(wc.color.fg).contrast(Color(wc.color.bg))
    }
);

function generateContrast (c) {
    let color = Color(c);
    let contrast = color.lighten(1).whiten(0.5);
    return contrast.hex()
}
    

const ingredientTexts = (list, out = []) => {
    for (const i of list || []) {
        if (i?.text) out.push(i.text);
        if (i?.ingredients) ingredientTexts(i.ingredients, out);
    }
    return out;
};

/**
   Which palette a recipe wears. The rules are tried in list order, but on one
   part of the recipe at a time: the title first, then the categories, then
   (only for rules flagged `ingredient: true`, the distinctive ones) the
   ingredients. So "Beef Soup" with carrots in it is beef, "Carrot Soup" is
   carrot, and within one pass the list order decides ("carrot" before
   "curry" before "soup").
*/
export function getColor (recipe) {
    if (recipe) {
        const passes = [
            [(r) => r.test(recipe.title ?? ''), () => true],
            [(r) => (recipe.categories ?? []).some((c) => c?.name && r.test(c.name)), () => true],
            [(r) => ingredientTexts(recipe.ingredients).some((t) => r.test(t)), (w) => w.ingredient],
        ];
        for (const [hits, allowed] of passes) {
            for (const w of wordColors) {
                if (allowed(w) && hits(w.matcher)) return w.color;
            }
        }
    }
    // generic...
    return {
        fg: '#fff0a3',
        bg : '#7a4443',
        accent: '#fff0a3'
    }
}

export function getStyle (recipe, otherStyle='') {
    let color = getColor(recipe);
    if (color) {
        return `--accent-bg: ${color.bg}; --accent-fg: ${color.fg};${otherStyle}`
    } else {
        return otherStyle;
    }
}
