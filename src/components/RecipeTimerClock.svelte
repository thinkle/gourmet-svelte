<script>
  import Timer from "../utils/timerDrawer.js";
  import Times from "../utils/times.js";

  let { seconds, paused } = $props();
  const size = 72;
  let canvas = $state();
  let context = $state(null);
  $effect(() => { context = canvas?.getContext("2d"); });

  $effect(() => {
    if (!context) return;
    const clock = Timer({
      ctx: context, timerSize: size, secondHand: true, bgColor: "transparent",
      clockColor: "currentColor", textColor: "currentColor", activeTimeColor: "currentColor",
    });
    if (paused) clock.pause();
    clock.draw(seconds);
  });
</script>

<div class="recipe-timer-clock" role="img" aria-label="{Times.getTimeLabel(seconds)} remaining">
  <canvas bind:this={canvas} width={size} height={size} hidden={!context}></canvas>
  {#if !context}{Times.getTimeLabel(seconds)}{/if}
</div>
