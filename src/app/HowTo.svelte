<!-- On a start page: the steps to get to an answer, beside a screenshot. -->
<script lang="ts">
  interface Props {
    title: string
    steps: string[]
    /** A screenshot in public/, 1440 by 810, of synthetic data. */
    image: string
    alt: string
    /** The colour behind the screenshot, as a class. The same as the drop zone's. */
    zone?: string
  }
  let { title, steps, image, alt, zone = 'bg-drop' }: Props = $props()
  const id = $props.id()
</script>

<section class="bg-chrome mx-auto mt-16 grid max-w-5xl overflow-hidden rounded-md lg:grid-cols-[1.2fr_1fr]" aria-labelledby={id}>
  <div class="p-6 sm:p-8">
    <h2 {id} class="text-xl font-semibold text-balance">{title}</h2>
    <ol class="marker:text-soft mt-4 list-decimal space-y-3 pl-5 marker:font-semibold">
      {#each steps as step (step)}<li class="pl-2">{step}</li>{/each}
    </ol>
  </div>
  <!-- Cropped to the top left, where the text is still readable. -->
  <div class="{zone} relative min-h-72 overflow-hidden">
    <img class="absolute top-8 left-8 h-[calc(100%-2rem)] w-[calc(100%-2rem)] rounded-tl object-cover object-left-top" src={image} width="1440" height="810" {alt} />
  </div>
</section>
