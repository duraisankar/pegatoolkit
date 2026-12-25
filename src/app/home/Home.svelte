<!-- The home page. The build also renders it into index.html, so it must not touch the browser while rendering. -->
<script lang="ts">
  import Icon from '#shared/ui/Icon.svelte'
  import { NAME, SOURCE } from '../project.ts'
  import Promises from '../Promises.svelte'
  import { TOOLS } from '../tools.ts'

  let { dropped = false }: { dropped?: boolean } = $props()
</script>

<!-- The tools come first, and only they and the link have a colour. -->
<main class="min-w-0 flex-1 overflow-y-auto px-4 text-sm leading-6 sm:px-8">
  <div class="mx-auto max-w-5xl pt-12 pb-16 sm:pt-20">
    <h1 class="text-3xl font-semibold tracking-tight text-balance sm:text-4xl">Everyday tools for Pega developers <span aria-hidden="true">💪</span></h1>
    <p class="text-soft mt-3 text-base text-pretty">{NAME} is free, privacy-friendly and <a class="text-accent whitespace-nowrap underline" href={SOURCE} target="_blank" rel="noopener noreferrer">open source<span class="sr-only"> (opens in a new tab)</span><Icon name="newTab" class="ml-1 inline size-3.5 align-[-0.125em]" /></a>. Not affiliated with or endorsed by Pegasystems.</p>
    {#if dropped}<p class="text-bad bg-bad-row mt-6 rounded px-4 py-3" role="alert">Choose a tool first, then drop your file there.</p>{/if}

    <div class="mt-10 grid gap-4 md:grid-cols-2 md:gap-6">
      {#each TOOLS as t (t.id)}
        <!-- The link's ::after covers the card, so a click anywhere in it opens the tool. It also shows the focus. -->
        <article class="border-line hover:border-soft/50 active:bg-chrome group relative rounded-xl border p-6 transition-[border-color] duration-150">
          <div class="flex items-center gap-4">
            <span class="{t.zone} grid size-10 shrink-0 place-items-center rounded-lg text-white"><Icon name={t.icon} class="size-6" /></span>
            <h2 class="flex-1 text-lg font-semibold"><a class="after:outline-accent after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2" href="/{t.path}/">{t.name}</a></h2>
            <Icon name="next" class="text-soft group-hover:text-ink -mr-1 size-5 transition-[color,translate] duration-150 motion-safe:group-hover:translate-x-0.5" />
          </div>
          <!-- In line with the name: the tile and its gap are 14 wide. -->
          <div class="mt-3 text-pretty sm:pl-14">
            <p>{t.card.opens}</p>
            <ul class="text-soft mt-4 space-y-1">
              {#each t.card.points as point (point)}<li>{point}</li>{/each}
            </ul>
          </div>
        </article>
      {/each}
    </div>

    <div class="mt-12"><Promises class="gap-x-10 md:grid-cols-3" /></div>
  </div>
</main>
