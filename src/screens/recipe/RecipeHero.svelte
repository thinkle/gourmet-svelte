<script>
  // The head of the recipe page: one card in the recipe's color holding the
  // title, its actions, where it came from and the facts (Prep, Cook, Makes ...).
  // A photo, if there is one, is a panel of that card: it fills the card's
  // height and is cropped to fit, so a photo of any size or shape never pushes
  // the recipe down the page. Click it to see it whole. On a narrow screen it
  // is a short strip across the top of the card. Categories follow the card.
  import { Button, Surface } from "contain-css-svelte";
  import AmountInput from "../../components/AmountInput.svelte";
  import CategoryTag from "../../components/CategoryTag.svelte";
  import { fmtTime, stars, recipeRole, sourceItems } from "../../app/lib.js";
  import { floatToFrac } from "../../utils/numbers.js";
  // A yield scaled by the multiplier: "24 cookies" x 2 -> "48 cookies".
  const scaled = (n) => (Number(n) > 0 ? floatToFrac(Number(n) * mult) : (n ?? ""));
  let { recipe, mult = $bindable(1), onedit, onshare, onsettimer } = $props();

  // "preptime", "Cook time", "total" -> "Prep", "Cook", "Total"
  const label = (n) => {
    const s = (n ?? "").trim().replace(/[\s_-]*time$/i, "").trim();
    return s ? s[0].toUpperCase() + s.slice(1) : "Time";
  };
  const times = $derived(
    (recipe.times ?? [])
      .map((t) => {
        const seconds = Number(t.seconds);
        const timed = Number.isFinite(seconds) && seconds > 0;
        return {
          label: label(t.name), seconds: timed ? seconds : null,
          value: timed ? (seconds < 60 ? `${seconds} sec` : fmtTime(seconds)) : (t.text ?? ""),
        };
      })
      .filter((t) => t.value),
  );
  const yields = $derived((recipe.yields ?? []).filter((y) => y?.amount || y?.unit));
  const sources = $derived(sourceItems(recipe));
  const cats = $derived(recipe.tidyCats.slice(0, 8));
  const hasFacts = $derived(Boolean(recipe.rating || times.length || yields.length));

  // The photo's own shape, learned when it loads. It only picks how wide the
  // photo's panel is; the card's text, not the photo, sets the card's height.
  let ratio = $state(1.5);
  const portrait = $derived(ratio < 0.95);
  let whole = $state(false); // the photo shown uncropped, at its own shape
  const onload = (e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) ratio = i.naturalWidth / i.naturalHeight; };
</script>

<header class="hero" class:photo={recipe.photo} class:portrait class:whole>
  <Surface colorRole="recipe" class="hero-card"
    style="{recipeRole(recipe.color)} --ratio: {ratio}">
    {#if recipe.photo}
      <button type="button" class="hero-photo" aria-expanded={whole}
        aria-label={whole ? "Shrink the photo" : "Show the whole photo"} onclick={() => (whole = !whole)}>
        <img src={recipe.photo} alt="" {onload} />
      </button>
    {/if}
    <div class="hero-body">
      <div class="title-row">
        <h1>{recipe.title}</h1>
        {#if onedit || onshare}
          <div class="band-actions">
            {#if onshare}<Button class="band-action" onclick={onshare}>Share</Button>{/if}
            {#if onedit}<Button class="band-action" onclick={onedit}>Edit</Button>{/if}
          </div>
        {/if}
      </div>
      {#if sources.length}
        <p class="sources">From
          <!-- The separator is an expression: a literal ", " here loses its
               trailing space to whitespace trimming at the block boundary. -->
          {#each sources as s, i}{#if i}{", "}{/if}{#if s.url}<a href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>{:else}{s.label}{/if}{/each}
        </p>
      {/if}
      {#if hasFacts}
        <dl class="facts">
          {#if recipe.rating}<div><dt>Rating</dt><dd class="stars">{stars(recipe.rating)}</dd></div>{/if}
          {#each times as t}
            <div><dt>{t.label}</dt><dd>
              {#if t.seconds && onsettimer}
                <button type="button" class="recipe-time" aria-label="Set a {t.label} timer for {t.value}"
                  onclick={() => onsettimer(t.value, t.seconds, t.label)}>{t.value}</button>
              {:else}{t.value}{/if}
            </dd></div>
          {/each}
          {#each yields as y}
            <div><dt>Makes</dt>
              <!-- A yield with a number scales the recipe: "for 30 empanadas" is x 1 1/4. -->
              <dd>{#if Number(y.amount) > 0}
                <AmountInput times={false} unit={y.unit ?? ""} label="Scale the recipe to this many {y.unit || 'servings'}"
                  bind:value={() => Number(y.amount) * mult, (v) => (mult = v / Number(y.amount))} />
              {:else}{scaled(y.amount)} {y.unit ?? ""}{/if}</dd></div>
          {/each}
        </dl>
      {/if}
    </div>
  </Surface>
  {#if cats.length}
    <ul class="cats" aria-label="Categories">{#each cats as c}<li><CategoryTag name={c} /></li>{/each}</ul>
  {/if}
</header>

<style>
  .hero {
    container-type: inline-size;
    display: grid;
    gap: 0.75rem;
    /* Lined up with the recipe's text below, not stretched across a wide pane. */
    max-width: 52rem;
    margin: 0 auto 1.5rem;
  }
  .hero :global(.hero-card) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    border-radius: 0.75rem;
    border-inline-start: 0.5rem solid var(--recipe-accent);
    overflow: hidden;
    box-shadow: 0 0.25rem 1rem rgb(0 0 0 / 0.18);
  }
  /* Beside a photo the stripe would only frame the picture: the photo's
     edge does that job, and the title still wears the accent. */
  .hero.photo :global(.hero-card) { border-inline-start: 0; }
  .hero-body {
    display: grid;
    gap: 0.6rem;
    align-content: start;
    padding: 0.9rem 1.25rem 1.1rem;
    min-width: 0;
  }
  /* Edit belongs to the recipe, so it rides at the end of the title's line,
     the way the app's own actions ride in the top bar. */
  .title-row { display: flex; align-items: start; gap: 1rem; }
  h1 {
    flex: 1;
    min-width: 0;
    margin: 0;
    font-family: var(--recipe-font-family);
    font-size: clamp(1.6rem, 1rem + 3cqi, 2.6rem);
    line-height: 1.15;
    text-wrap: balance;
  }
  .band-actions { display: flex; flex-wrap: wrap; justify-content: end; }
  /* Quiet until you point at it: the card's own color, not a slab on top. */
  .hero :global(.band-action) {
    flex: none;
    --button-bg: transparent;
    --button-fg: color-mix(in oklab, currentColor 72%, transparent);
    --button-border-color: transparent;
    --button-box-shadow: none;
    --button-hover-bg: color-mix(in oklab, currentColor 18%, transparent);
    --button-hover-fg: currentColor;
    --button-hover-filter: none;
  }
  /* Secondary text in the card is the card's ink, softened. */
  .sources { margin: 0; color: color-mix(in oklab, currentColor 80%, transparent); }
  .sources a { color: inherit; }
  .facts {
    display: flex; flex-wrap: wrap; gap: 0.6rem 2rem;
    margin: 0.2rem 0 0; padding: 0.6rem 0 0;
    border-top: 1px solid color-mix(in oklab, currentColor 22%, transparent);
  }
  .facts div { display: grid; gap: 0.1rem; }
  dt {
    font-size: 0.72rem; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase;
    color: color-mix(in oklab, currentColor 72%, transparent);
  }
  dd { margin: 0; font-size: 1.1rem; font-weight: 500; }
  .facts :global(.recipe-time) { color: inherit; }
  .stars { letter-spacing: 0.1em; }
  .cats { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0; padding: 0 0.25rem; list-style: none; }

  /* The photo: a panel of the card, cropped to whatever room the card has. */
  .hero-photo {
    position: relative;
    display: block;
    margin: 0; padding: 0; border: 0;
    background: color-mix(in oklab, currentColor 10%, transparent);
    cursor: zoom-in;
    overflow: hidden;
  }
  .hero-photo:focus-visible { outline: 3px solid currentColor; outline-offset: -3px; }
  img {
    position: absolute; inset: 0;
    width: 100%; height: 100%;
    object-fit: cover;
    display: block;
  }
  /* Narrow: a strip across the top of the card, never taller than a strip. */
  .hero-photo { aspect-ratio: max(var(--ratio), 2); max-height: 12rem; width: 100%; }

  /* Wide enough: the photo stands beside the text and takes the card's height.
     A tall photo gets a narrow panel, a wide one a broader panel. */
  @container (min-width: 34rem) {
    .hero.photo :global(.hero-card) {
      grid-template-columns: clamp(11rem, 38%, 20rem) minmax(0, 1fr);
      min-height: 12rem;
    }
    .hero.photo.portrait :global(.hero-card) {
      grid-template-columns: clamp(9rem, 26%, 13rem) minmax(0, 1fr);
      min-height: 13rem;
    }
    .hero-photo { aspect-ratio: auto; max-height: none; height: 100%; }
  }

  /* Seen whole: the photo spans the card, at its own shape, above the text. */
  .hero.photo.whole :global(.hero-card) { grid-template-columns: minmax(0, 1fr); min-height: 0; }
  .whole .hero-photo {
    aspect-ratio: var(--ratio);
    height: auto;
    max-height: 80dvh;
    cursor: zoom-out;
  }
  .whole img { object-fit: contain; }
</style>
